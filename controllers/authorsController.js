const dbConnection = require("../utils/postgresDBPool");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

module.exports.changeAuthorStatus = catchAsync(async (req, res, next) => {
  const { actualState, myStatus } = req.body;
  const { id } = req.params;

  const result = await dbConnection.query(
    `UPDATE authorUsers 
     SET actualState = $1, myStatus = $2 
     WHERE authorId = $3`,
    [parseInt(actualState), myStatus, id]
  );

  if (result.rowCount === 0) {
    return next(new AppError("Failed to update author status", 500));
  }
  return res.status(200).json({
    success: true,
    message: "Author status updated successfully",
  });
});
module.exports.getAllAuthors = catchAsync(async (req, res, next) => {
  const { rows: authors } = await dbConnection.query(`SELECT * FROM authorUsers`);

  if (!authors) {
    return next(new AppError("Failed to fetch authors", 500));
  }
  return res.status(200).json({
    success: true,
    authors,
  });
});
