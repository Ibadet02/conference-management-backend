const dbConnection = require("./postgresDBPool");

module.exports.checkIfUserExists = async (user_id, user_name) => {
  const { rows } = await dbConnection.query(
    `SELECT * FROM admin WHERE id = $1 AND login = $2 AND status = 1`,
    [user_id, user_name]
  );

  return rows[0] ? true : false;
};
