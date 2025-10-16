const dbConnection = require("../utils/postgresDBPool");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

module.exports.createConference = catchAsync(async (req, res, next) => {
  const { title, topic, description, deadline } = req.body;
  const { startDate, endDate } = deadline;
  const createdOn = new Date().toISOString();

  const result = await dbConnection.query(
    `INSERT INTO conferences 
      (title, topic, description, createdOn, deadlineStartDate, deadlineEndDate) 
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [title, topic, description, createdOn, startDate, endDate]
  );

  if (result.rowCount === 0) {
    return next(new AppError("Failed to create conference", 500));
  }

  const conferenceId = result.rows[0].id;

  return res.status(201).json({
    success: true,
    message: "Conference created successfully",
    conference: {
      id: conferenceId,
      title,
      topic,
      description,
      createdOn,
      deadline: { startDate, endDate },
    },
  });
});
module.exports.editConference = catchAsync(async (req, res, next) => {
  const { id, title, topic, description, deadline } = req.body;
  const { startDate, endDate } = deadline;

  const result = await dbConnection.query(
    `UPDATE conferences 
     SET title = $1, topic = $2, description = $3, deadlineStartDate = $4, deadlineEndDate = $5 
     WHERE id = $6`,
    [title, topic, description, startDate, endDate, id]
  );

  if (result.rowCount === 0) {
    return next(new AppError("Failed to update conference", 500));
  }
  return res.status(200).json({
    success: true,
    message: "Conference updated successfully",
    conference: {
      id,
      title,
      topic,
      description,
      deadline: { startDate, endDate },
    },
  });
});
module.exports.deleteConference = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const result = await dbConnection.query(
    `DELETE FROM conferences WHERE id = $1`,
    [id]
  );

  if (result.rowCount === 0) {
    return next(new AppError("Failed to delete conference", 500));
  }
  return res.status(200).json({
    success: true,
    message: "Conference deleted successfully",
  });
});
module.exports.getAllConferences = catchAsync(async (req, res, next) => {
  const { rows: conferences } = await dbConnection.query(`SELECT * FROM conferences`);

  return res.status(200).json({
    success: true,
    conferences: conferences.map((conference) => ({
      ...conference,
      deadline: {
        startDate: conference.deadlinestartdate,
        endDate: conference.deadlineenddate,
      },
    })),
  });
});
