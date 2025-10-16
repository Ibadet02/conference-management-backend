const dbConnection = require("../utils/postgresDBPool");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

module.exports.createSubmission = catchAsync(async (req, res, next) => {
  const {
    abstract,
    authors,
    abstractApproved,
    academicInterest,
    adminResponseMade,
    abstractUpdated,
    correspondingAuthor,
    projectId,
    assignedReviewers,
    paperUpdateRequest,
    finalResult,
    fileId,
  } = req.body;

  const processedAuthors = authors ? authors.join(",") : "";
  const processedAssignedReviewers = assignedReviewers
    ? assignedReviewers.join(",")
    : "";

  // Insert into abstracts and get the id
  const { rows: abstractRows } = await dbConnection.query(
    `INSERT INTO abstracts (abstract, abstractapproved, abstractupdated)
     VALUES ($1, $2, $3) RETURNING id`,
    [abstract, abstractApproved, abstractUpdated]
  );

  if (!abstractRows[0]) {
    return next(new AppError("Failed to create abstract", 500));
  }

  const abstractId = abstractRows[0].id;

  const { rowCount: submittedPaperCount } = await dbConnection.query(
    `INSERT INTO submittedpapers 
     (fileid, abstractid, conferenceid, paperupdaterequest, assignedreviewers, finalresult, correspondingauthorid, adminresponsemade, authors, academicinterest, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      fileId,
      abstractId,
      projectId,
      paperUpdateRequest ?? false,
      processedAssignedReviewers,
      finalResult,
      correspondingAuthor,
      adminResponseMade ?? false,
      processedAuthors,
      academicInterest,
      "",
    ]
  );

  if (!submittedPaperCount) {
    return next(new AppError("Failed to create submission", 500));
  }

  return res.status(201).json({
    success: true,
    message: "Submission created successfully",
    submission: {
      abstract,
      authors,
      abstractApproved,
      academicInterest,
      adminResponseMade,
      abstractUpdated,
      correspondingAuthor,
      projectId,
      assignedReviewers,
      paperUpdateRequest,
      finalResult,
      fileId,
    },
  });
});

module.exports.editSubmission = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const {
    abstract,
    authors,
    abstractApproved,
    academicInterest,
    adminResponseMade,
    abstractUpdated,
    correspondingAuthor,
    projectId,
    assignedReviewers,
    paperUpdateRequest,
    finalResult,
    fileId,
  } = req.body;

  const processedAuthors = authors ? authors.join(",") : "";
  const processedAssignedReviewers = assignedReviewers
    ? assignedReviewers.join(",")
    : "";

  const { rowCount: abstractCount } = await dbConnection.query(
    `UPDATE abstracts SET abstract = $1, abstractapproved = $2, abstractupdated = $3 WHERE id = $4`,
    [abstract, abstractApproved, abstractUpdated, id]
  );

  if (!abstractCount) {
    return next(new AppError("Failed to update abstract", 500));
  }

  const { rowCount: submittedPaperCount } = await dbConnection.query(
    `UPDATE submittedpapers 
     SET fileid=$1, conferenceid=$2, paperupdaterequest=$3, assignedreviewers=$4, finalresult=$5, correspondingauthorid=$6, adminresponsemade=$7, authors=$8, academicinterest=$9
     WHERE abstractid=$10`,
    [
      fileId,
      projectId,
      paperUpdateRequest ?? false,
      processedAssignedReviewers,
      finalResult,
      correspondingAuthor,
      adminResponseMade ?? false,
      processedAuthors,
      academicInterest,
      id,
    ]
  );

  if (!submittedPaperCount) {
    return next(new AppError("Failed to update submission", 500));
  }

  return res.status(200).json({
    success: true,
    message: "Submission updated successfully",
    submission: {
      abstract,
      authors,
      abstractApproved,
      academicInterest,
      adminResponseMade,
      abstractUpdated,
      correspondingAuthor,
      projectId,
      assignedReviewers,
      paperUpdateRequest,
      finalResult,
      fileId,
    },
  });
});

module.exports.getAllSubmissionsForAuthor = catchAsync(async (req, res, next) => {
  const { authorId } = req.params;

  let submissionsQuery = `
    SELECT sp.*, ab.* FROM submittedpapers sp
    JOIN abstracts ab ON sp.abstractid = ab.id
  `;
  const params = [];
  if (authorId) {
    submissionsQuery += ` WHERE sp.correspondingauthorid = $1`;
    params.push(authorId);
  }

  const { rows: submissions } = await dbConnection.query(submissionsQuery, params);

  return res.status(200).json({
    success: true,
    submissions: submissions.map((submission) => ({
      ...submission,
      authors: submission.authors ? submission.authors.split(",") : [],
      assignedReviewers: submission.assignedreviewers
        ? submission.assignedreviewers.split(",")
        : [],
      projectId: submission.conferenceid,
      correspondingAuthor: submission.correspondingauthorid,
    })),
  });
});

// More functions (approveAndRejectPaperAbstract, addReviewersToSubmission, addReviewToSubmission, getReviewForReviewerAndSubmission, getAllReviews, getAllFinalReviews, addFinalResultToSubmission, getMyFinalResults) 
// should follow the same pattern: 
// 1) replace ? → $n, 2) use rowCount, 3) replace MySQL JSON aggregation with json_agg + json_build_object, 4) remove .promise()
