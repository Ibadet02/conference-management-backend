const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");
const jwt = require("jsonwebtoken");
const translate = require("../utils/i18n");
const helperMethods = require("../utils/authHelperMethods");
const dbConnection = require("../utils/postgresDBPool");

module.exports.login = catchAsync(async (req, res, next) => {
  const lang = req.headers["language"] ?? "en";
  const { user_name, password } = req.body;

  if (!(user_name && password)) {
    return next(
      new AppError(translate("missing_credentials_message", lang), 400)
    );
  }

  const { rows: user } = await dbConnection.query(
    `SELECT * FROM users WHERE email = $1 AND password = $2`,
    [user_name, password]
  );

  if (!user[0]) {
    return next(
      new AppError(translate("invalid_credentials_message", lang), 400)
    );
  }

  let userData;
  if (user[0].roletype === "reviewer") {
    const { rows: reviewer } = await dbConnection.query(
      `SELECT * FROM reviewerUsers WHERE reviewerId = $1`,
      [user[0].id]
    );
    userData = reviewer[0];
  } else if (user[0].roletype === "author") {
    const { rows: author } = await dbConnection.query(
      `SELECT * FROM authorUsers WHERE authorId = $1`,
      [user[0].id]
    );
    userData = author[0];
  }

  const token = jwt.sign(
    {
      user_id: user[0].id,
      user_name,
    },
    process.env.JWT_TOKEN_KEY,
    {
      expiresIn: process.env.JWT_EXPIRES_IN,
    }
  );
  const currentTime = new Date();
  currentTime.setMinutes(
    currentTime.getMinutes() + parseInt(process.env.JWT_EXPIRES_IN)
  );

  const { password: pw, ...restUser } = user[0];
  return res.status(200).json({
    success: true,
    token,
    valid_until: currentTime.toISOString(),
    user: { ...restUser, ...userData },
  });
});
module.exports.register = catchAsync(async (req, res, next) => {
  const lang = req.headers["language"] ?? "en";
  const {
    user_name,
    password,
    type,
    firstName,
    lastName,
    affiliation,
    email,
    phone,
    academicInterest,
    reviewCapacity,
    program,
    supervisor,
    myStatus,
    actualState,
    paperUpdated,
  } = req.body;
  if (!(user_name && password && type)) {
    return next(
      new AppError(translate("missing_credentials_message", lang), 400)
    );
  }

  const { rows: existingUser } = await dbConnection.query(
    `SELECT * FROM users WHERE email = $1`,
    [user_name]
  );

  if (existingUser[0]) {
    return next(new AppError("User already exists!", 400));
  }

  const { rows: insertedUser } = await dbConnection.query(
    `INSERT INTO users (email, password, roleType)
     VALUES ($1, $2, $3) RETURNING id`,
    [user_name, password, type]
  );

  const nextId = insertedUser[0].id;

  if (type === "reviewer") {
    await dbConnection.query(
      `INSERT INTO reviewerUsers 
       (reviewerId, firstName, lastName, affiliation, email, phone, academicInterest, reviewCapacity)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        nextId,
        firstName,
        lastName,
        affiliation.selectedOption,
        email,
        phone,
        academicInterest.selectedOption,
        reviewCapacity.selectedOption,
      ]
    );
  } else if (type === "author") {
    await dbConnection.query(
      `INSERT INTO authorUsers (
        authorId, firstName, lastName, affiliation, email, phone, 
        academicInterest, program, supervisor, myStatus, actualState, paperUpdated
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        nextId,
        firstName,
        lastName,
        affiliation.selectedOption,
        email,
        phone,
        academicInterest.selectedOption,
        program.selectedOption,
        supervisor.selectedOption,
        myStatus ?? "",
        actualState ?? 0,
        paperUpdated ?? 0,
      ]
    );
  }

  return res.status(200).json({
    success: true,
    message: "User created successfully!",
    userId: nextId,
  });
});

module.exports.refreshToken = catchAsync(async (req, res, next) => {
  const lang = req.headers["language"] ?? "en";
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.split(" ")[1]) {
    return next(new AppError(translate("token_error_message", lang), 403));
  }

  const token = authHeader.split(" ")[1];
  let decodedUser;
  jwt.verify(token, process.env.JWT_TOKEN_KEY, (err, user) => {
    if (err && err.name !== "TokenExpiredError") {
      throw err;
    }
    decodedUser = jwt.decode(token);
  });

  if (
    decodedUser &&
    !(await helperMethods.checkIfUserExists(
      decodedUser.user_id,
      decodedUser.user_name
    ))
  ) {
    return next(new AppError(translate("user_deleted_message", lang), 404));
  }

  const refreshToken = jwt.sign(
    {
      user_id: decodedUser?.user_id,
      user_name: decodedUser?.user_name,
      key: `${Math.random() * parseInt(decodedUser.user_id)}_{${
        decodedUser.user_name.toUpperCase()
      }}`,
    },
    process.env.JWT_TOKEN_KEY,
    {
      expiresIn: process.env.JWT_EXPIRES_IN,
    }
  );
  const currentTime = new Date();
  currentTime.setMinutes(
    currentTime.getMinutes() + parseInt(process.env.JWT_EXPIRES_IN)
  );
  return res.status(200).json({
    success: true,
    token: refreshToken,
    valid_until: currentTime.toISOString(),
  });
});
module.exports.resetAuthorStatus = catchAsync(async (req, res, next) => {
  const { rowCount } = await dbConnection.query(
    `UPDATE authorUsers SET actualState = NULL, myStatus = NULL, paperUpdated = 0`
  );
  if (rowCount === 0) {
    return next(new AppError("Failed to reset author status", 500));
  }
  return res.status(200).json({
    success: true,
    message: "Author status reset successfully",
  });
});
module.exports.getUserDetails = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { rows: user } = await dbConnection.query(
    `SELECT * FROM users WHERE id = $1`,
    [id]
  );
  if (!user[0]) {
    return next(new AppError("User not found", 404));
  }
  let userData;
  if (user[0].roletype === "reviewer") {
    const { rows: reviewer } = await dbConnection.query(
      `SELECT * FROM reviewerUsers WHERE reviewerId = $1`,
      [id]
    );
    userData = reviewer[0];
  } else if (user[0].roletype === "author") {
    const { rows: author } = await dbConnection.query(
      `SELECT * FROM authorUsers WHERE authorId = $1`,
      [id]
    );
    userData = author[0];
  }
  return res.status(200).json({
    success: true,
    user: { ...user[0], ...userData },
  });
});
