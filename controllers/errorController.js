const AppError = require("./../utils/appError");
const logger = require("../utils/logger");

const handleCastErrorDB = (err) => {
  const message = `Invalid ${err.path || "input"}: ${err.value || ""}`;
  return new AppError(message, 400);
};

const handleDuplicateFields = (err) => {
  // PostgreSQL duplicate key error code: 23505
  const value = err.detail ? err.detail.match(/Key \((.*?)\)=\((.*?)\)/) : null;
  const field = value ? value[1] : "field";
  const val = value ? value[2] : "value";
  const message = `Duplicate field value ${field}=${val}, please use another value.`;
  return new AppError(message, 400);
};

const handleValidationErrorDB = (err) => {
  const errors = err.errors ? Object.values(err.errors).map((el) => el.message) : [];
  const message = `Invalid input data. ${errors.join(". ")}`;
  return new AppError(message, 400);
};

const handleJWTError = () => new AppError("Invalid token, please login again", 401);
const handleJWTExpiredError = () => new AppError("Your token has expired. Please login again", 401);
const handleBodyParserError = (err) => new AppError(`The Body Content is Invalid: ${err.message}`, 400);

const sendErrorDev = (err, res) => {
  res.status(err.statusCode).json({
    status: err.status,
    error: err,
    message: err.message,
    stack: err.stack,
  });
};

const sendErrorProd = (err, req, res) => {
  if (err.isOperational) {
    res.status(err.statusCode).json({
      status: err.status,
      message: err.message,
    });
  } else {
    const user = req.user ? req.user.toObject : {};
    const request = {
      method: req.method,
      url: req.url,
      body: { ...req.body },
      params: { ...req.params },
      query: { ...req.query },
      user: { ...user },
      headers: { ...req.headers },
      rawHeaders: { ...req.rawHeaders },
    };

    logger.log("error", "This is an unhandled error", { request, err });
    console.log("For dev only", err.message);

    res.status(500).json({
      status: "error",
      message: "Error. Sorry you can't proceed.",
      dev_message: err.message,
      error_code: err.code,
    });
  }
};

module.exports = (err, req, res, next) => {
  err.statusCode = err.statusCode || 400;
  err.status = err.status || "error";

  if (process.env.NODE_ENV === "development") {
    sendErrorDev(err, res);
  } else {
    let error = { ...err };
    error.message = err.message;
    error.name = err.name;

    if (error.name === "CastError" || error.code === "22P02") error = handleCastErrorDB(error); // Postgres invalid input
    else if (error.code === "23505") error = handleDuplicateFields(error); // Postgres duplicate key
    else if (error.name === "ValidationError") error = handleValidationErrorDB(error);
    else if (error.name === "JsonWebTokenError") error = handleJWTError();
    else if (error.name === "TokenExpiredError") error = handleJWTExpiredError();
    else if (
      error.type === "entity.parse.failed" &&
      error.message.includes("in JSON at position")
    ) {
      error = handleBodyParserError(error);
    }

    sendErrorProd(error, req, res);
  }
};
