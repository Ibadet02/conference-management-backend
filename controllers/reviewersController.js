const dbConnection = require("../utils/postgresDBPool");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

module.exports.getAllReviewers = catchAsync(async (req, res, next) => {
  const { rows: reviewers } = await dbConnection.query(`SELECT * FROM reviewerUsers`);

  if (!reviewers) {
    return next(new AppError("Failed to fetch reviewers", 500));
  }

  return res.status(200).json({
    success: true,
    reviewers: reviewers.map((reviewer) => ({
      ...reviewer,
      reviewerId: reviewer.reviewerid || reviewer.id,
      id: reviewer.reviewerid || reviewer.id,
    })),
  });
});

module.exports.getReviewer = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const { rows: reviewer } = await dbConnection.query(
    `SELECT * FROM reviewerUsers WHERE reviewerId = $1`,
    [id]
  );

  if (!reviewer[0]) {
    return next(new AppError("Failed to fetch reviewer", 500));
  }

  // Get submissions assigned to the reviewer
  const { rows: submissions } = await dbConnection.query(
    `
    SELECT 
      sp.*,
      ab.*,
      CASE 
        WHEN r.reviewerId IS NULL THEN NULL
        ELSE json_build_object(
          'reviewerId', r.reviewerId,
          'paperId', r.paperId,
          'recommendation', r.recommendation,
          'academicQuality', r.academicQuality,
          'academicQualityComment', r.academicQualityComment,
          'contribution', r.contribution,
          'contributionComment', r.contributionComment,
          'language', r.language,
          'languageComment', r.languageComment,
          'literatureReviewAndBibliography', r.literatureReviewAndBibliography,
          'literatureReviewAndBibliographyComment', r.literatureReviewAndBibliographyComment,
          'commentsForOrganizingCommittee', r.commentsForOrganizingCommittee,
          'novelty', r.novelty,
          'noveltyComment', r.noveltyComment,
          'styleAndFormat', r.styleAndFormat,
          'styleAndFormatComment', r.styleAndFormatComment,
          'summary', r.summary,
          'topic', r.topic,
          'topicComment', r.topicComment,
          'verificationOfResults', r.verificationOfResults,
          'verificationOfResultsComment', r.verificationOfResultsComment
        )
      END AS review
    FROM submittedPapers sp
    JOIN abstracts ab ON sp.abstractId = ab.id
    LEFT JOIN reviews r ON sp.id = r.paperId AND r.reviewerId = $1
    WHERE $1 = ANY(string_to_array(sp.assignedReviewers, ',')::int[])
    `,
    [id]
  );

  const toBeReviewedPapers = [];
  const reviewedPapers = [];
  submissions.forEach((submission) => {
    if (submission.review) reviewedPapers.push(submission);
    else toBeReviewedPapers.push(submission);
  });

  return res.status(200).json({
    success: true,
    reviewer: {
      ...reviewer[0],
      id: reviewer[0].reviewerid || reviewer[0].id,
      assessedPapers: {
        toBeReviewedPapers: toBeReviewedPapers.map((submission) => ({
          ...submission,
          authors: submission.authors ? submission.authors.split(",") : [],
          assignedReviewers: submission.assignedreviewers
            ? submission.assignedreviewers.split(",")
            : [],
          projectId: submission.conferenceid,
          correspondingAuthor: submission.correspondingauthorid,
          reviewerId: reviewer[0].reviewerid || reviewer[0].id,
        })),
        reviewedPapers: reviewedPapers.map((submission) => ({
          ...submission,
          authors: submission.authors ? submission.authors.split(",") : [],
          assignedReviewers: submission.assignedreviewers
            ? submission.assignedreviewers.split(",")
            : [],
          projectId: submission.conferenceid,
          correspondingAuthor: submission.correspondingauthorid,
          reviewerId: reviewer[0].reviewerid || reviewer[0].id,
          ...submission.review,
        })),
      },
    },
  });
});
