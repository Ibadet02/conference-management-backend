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

module.exports.approveAndRejectPaperAbstract = catchAsync(
  async (req, res, next) => {
    const { submissionId } = req.params;
    const { note, abstractApproved, adminResponseMade, abstractUpdated } =
      req.body;

    // Update abstract
    const abstractResult = await pool.query(
      `UPDATE abstracts SET abstractApproved = $1, abstractUpdated = $2 WHERE id = $3`,
      [abstractApproved, abstractUpdated, submissionId]
    );

    if (abstractResult.rowCount === 0) {
      return next(new AppError("Failed to update abstract", 500));
    }

    // Update submitted paper
    const paperResult = await pool.query(
      `UPDATE submittedPapers SET adminResponseMade = $1, note = $2 WHERE abstractId = $3`,
      [adminResponseMade, note, submissionId]
    );

    if (paperResult.rowCount === 0) {
      return next(new AppError("Failed to update submission", 500));
    }

    return res.status(200).json({
      success: true,
      message: "Abstract updated successfully",
    });
  }
);

module.exports.addReviewersToSubmission = catchAsync(async (req, res, next) => {
  const { submissionId } = req.params;
  const { reviewers } = req.body;

  // Join reviewers into a comma-separated string
  const processedReviewers = reviewers.join(",");

  // Update the submitted paper
  const result = await pool.query(
    `UPDATE submittedPapers SET assignedReviewers = $1 WHERE id = $2`,
    [processedReviewers, submissionId]
  );

  if (result.rowCount === 0) {
    return next(new AppError("Failed to assign reviewers", 500));
  }

  return res.status(200).json({
    success: true,
    message: "Reviewers assigned successfully",
  });
});

module.exports.addReviewToSubmission = catchAsync(async (req, res, next) => {
  const {
    reviewerId,
    paperId,
    recommendation,
    academicQuality,
    academicQualityComment,
    contribution,
    contributionComment,
    language,
    languageComment,
    literatureReviewAndBibliography,
    literatureReviewAndBibliographyComment,
    commentsForOrganizingCommittee,
    novelty,
    noveltyComment,
    styleAndFormat,
    styleAndFormatComment,
    summary,
    topic,
    topicComment,
    verificationOfResults,
    verificationOfResultsComment,
  } = req.body;

  const result = await pool.query(
    `INSERT INTO reviews (
      reviewerId, 
      paperId, 
      recommendation, 
      academicQuality, 
      academicQualityComment, 
      contribution, 
      contributionComment, 
      language, 
      languageComment, 
      literatureReviewAndBibliography, 
      literatureReviewAndBibliographyComment, 
      commentsForOrganizingCommittee, 
      novelty, 
      noveltyComment, 
      styleAndFormat, 
      styleAndFormatComment, 
      summary, 
      topic, 
      topicComment, 
      verificationOfResults, 
      verificationOfResultsComment
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 
      $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
    )`,
    [
      reviewerId,
      paperId,
      recommendation,
      academicQuality,
      academicQualityComment,
      contribution,
      contributionComment,
      language,
      languageComment,
      literatureReviewAndBibliography,
      literatureReviewAndBibliographyComment,
      commentsForOrganizingCommittee,
      novelty,
      noveltyComment,
      styleAndFormat,
      styleAndFormatComment,
      summary,
      topic,
      topicComment,
      verificationOfResults,
      verificationOfResultsComment,
    ]
  );

  if (result.rowCount === 0) {
    return next(new AppError("Failed to add review", 500));
  }

  return res.status(201).json({
    success: true,
    message: "Review added successfully",
  });
});

module.exports.getReviewForReviewerAndSubmission = catchAsync(
  async (req, res, next) => {
    const { reviewerId, submissionId } = req.params;

    const result = await pool.query(
      `SELECT * FROM reviews WHERE reviewerId = $1 AND paperId = $2`,
      [reviewerId, submissionId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    return res.status(200).json({
      success: true,
      review: result.rows[0],
    });
  }
);

module.exports.getAllReviews = catchAsync(async (req, res, next) => {
  const result = await pool.query(`
    SELECT 
      reviews.*,
      submittedPapers.authors,
      submittedPapers.assignedReviewers,
      submittedPapers.conferenceId,
      submittedPapers.correspondingAuthorId
    FROM reviews
    JOIN submittedPapers ON reviews.paperId = submittedPapers.id
    JOIN abstracts ON submittedPapers.abstractId = abstracts.id
  `);

  return res.status(200).json({
    success: true,
    reviews: result.rows.map((review) => ({
      ...review,
      authors: review.authors ? review.authors.split(",") : [],
      assignedReviewers: review.assignedReviewers
        ? review.assignedReviewers.split(",")
        : [],
      projectId: review.conferenceId,
      correspondingAuthor: review.correspondingAuthorId,
    })),
  });
});

module.exports.getAllFinalReviews = catchAsync(async (req, res, next) => {
  const result = await pool.query(`
    SELECT 
      reviews.*,
      submittedPapers.authors,
      submittedPapers.assignedReviewers,
      submittedPapers.conferenceId,
      submittedPapers.correspondingAuthorId
    FROM reviews
    JOIN submittedPapers ON reviews.paperId = submittedPapers.id
    JOIN abstracts ON submittedPapers.abstractId = abstracts.id
    WHERE submittedPapers.finalResult IS NOT NULL
  `);

  return res.status(200).json({
    success: true,
    reviews: result.rows.map((review) => ({
      ...review,
      authors: review.authors ? review.authors.split(",") : [],
      assignedReviewers: review.assignedReviewers
        ? review.assignedReviewers.split(",")
        : [],
      projectId: review.conferenceId,
      correspondingAuthor: review.correspondingAuthorId,
    })),
  });
});

module.exports.addFinalResultToSubmission = catchAsync(
  async (req, res, next) => {
    const { submissionId } = req.params;
    const { finalResult } = req.body;

    const result = await pool.query(
      `UPDATE submittedPapers SET finalResult = $1 WHERE id = $2 RETURNING id`,
      [finalResult, submissionId]
    );

    if (result.rowCount === 0) {
      return next(new AppError("Failed to add final result", 500));
    }

    return res.status(200).json({
      success: true,
      message: "Final result added successfully",
    });
  }
);

module.exports.getMyFinalResults = catchAsync(async (req, res, next) => {
  const { authorId } = req.params;

  const result = await pool.query(
    `SELECT 
        submittedPapers.*,
        abstracts.*,
        COALESCE(
          json_agg(
            json_build_object(
              'reviewerId', reviews.reviewerId,
              'paperId', reviews.paperId,
              'recommendation', reviews.recommendation,
              'academicQuality', reviews.academicQuality,
              'academicQualityComment', reviews.academicQualityComment,
              'contribution', reviews.contribution,
              'contributionComment', reviews.contributionComment,
              'language', reviews.language,
              'languageComment', reviews.languageComment,
              'literatureReviewAndBibliography', reviews.literatureReviewAndBibliography,
              'literatureReviewAndBibliographyComment', reviews.literatureReviewAndBibliographyComment,
              'commentsForOrganizingCommittee', reviews.commentsForOrganizingCommittee,
              'novelty', reviews.novelty,
              'noveltyComment', reviews.noveltyComment,
              'styleAndFormat', reviews.styleAndFormat,
              'styleAndFormatComment', reviews.styleAndFormatComment,
              'summary', reviews.summary,
              'topic', reviews.topic,
              'topicComment', reviews.topicComment,
              'verificationOfResults', reviews.verificationOfResults,
              'verificationOfResultsComment', reviews.verificationOfResultsComment
            )
          ) FILTER (WHERE reviews.paperId IS NOT NULL),
          '[]'
        ) AS recommendations
      FROM submittedPapers
      JOIN abstracts ON submittedPapers.abstractId = abstracts.id
      LEFT JOIN reviews ON submittedPapers.id = reviews.paperId
      WHERE submittedPapers.correspondingAuthorId = $1
        AND submittedPapers.finalResult IS NOT NULL
      GROUP BY submittedPapers.id, abstracts.id`,
    [authorId]
  );

  if (!result.rows) {
    return next(new AppError("Failed to fetch final results", 500));
  }

  return res.status(200).json({
    success: true,
    finalResults: result.rows.map((finalResult) => ({
      ...finalResult,
      recommendations: finalResult.recommendations,
      authors: finalResult.authors ? finalResult.authors.split(",") : [],
      assignedReviewers: finalResult.assignedReviewers
        ? finalResult.assignedReviewers.split(",")
        : [],
      projectId: finalResult.conferenceId,
      correspondingAuthor: finalResult.correspondingAuthorId,
    })),
  });
});

// More functions (approveAndRejectPaperAbstract, addReviewersToSubmission, addReviewToSubmission, getReviewForReviewerAndSubmission, getAllReviews, getAllFinalReviews, addFinalResultToSubmission, getMyFinalResults) 
// should follow the same pattern: 
// 1) replace ? → $n, 2) use rowCount, 3) replace MySQL JSON aggregation with json_agg + json_build_object, 4) remove .promise()
