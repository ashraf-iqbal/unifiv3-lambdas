import {
  invoke,
  saveToS3,
  getFromS3,
  executeSQL,
  deleteObject,
} from "./utils.mjs";

const FILENAME = "zzzUserModel.json";

export const getUserCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.[User] where RepositoryNumber = ${event.RepositoryNumber} and IsActive=1`
    );
    console.log("users", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migrateUsers = async (event, metaData) => {
  console.log("migrateUsers");
  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );
  const res = await executeSQL(
    `select * from dbo.[User] where RepositoryNumber = ${event.RepositoryNumber} and IsActive=1`
  );
  //console.log(res.result);
  const jsonArr = res.recordset; //JSON.parse(res1.result);

  let users = [];
  const companyId = event.companyId;
  jsonArr.forEach((l) => {
    if (
      companyId == "60B28F0D-221B-4990-AE04-C5633D5ADF26" &&
      l.email === "demo.admin.aec@unifilabs.com"
    )
      l.email = "piper@ssttest.net";
    l.companyId = companyId;
    //console.log(l);
    l.readGroups = [companyId];
    l.editGroups = [`-${companyId}`];
    l.createdAt = new Date().toISOString();
    l.updatedAt = new Date().toISOString();
    //l._createdBy = "migrateUnifi";
    //l._lastChangedBy = "migrateUnifi";
    l._lastChangedAt = Date.now();
    l._version = 1;
    l.__typename = "UserModel";
    l.modelName = "UserModel";
    l.CreatedSource = "migrateUnifi";
    delete l.readGroupsJson;
    delete l.editGroupsJson;
    //console.log(l);
    users.push(l);
  });
  //console.log(users);

  if (metaData.UserModel.initialCount !== users.length)
    console.warn(
      `Processed users ${users.length} does not equal expected ${metaData.UserModel.initialCount}`
    );
  metaData.UserModel.count = users.length;
  metaData.UserModel.exportedAt = new Date(Date.now()).toISOString();

  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(users)
  );
};
