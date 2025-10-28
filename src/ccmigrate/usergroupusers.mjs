import {
  invoke,
  saveToS3,
  getFromS3,
  executeSQL,
  deleteObject,
} from "./utils.mjs";

const FILENAME = "zzzUserGroupUserModel.json";

export const getUserGroupUserCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.UserGroupUser where RepositoryNumber = ${event.RepositoryNumber}`
    );
    console.log("usergroupusers", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migrateUserGroupUsers = async (event, metaData) => {
  console.log("migrateUserGroupUsers");
  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );
  const res = await executeSQL(
    `select * from dbo.UserGroupUser where RepositoryNumber = ${event.RepositoryNumber}`
  );
  //console.log(res.result);
  const jsonArr = res.recordset; //JSON.parse(res1.result);

  let userGroupUsers = [];
  const companyId = event.companyId;
  jsonArr.forEach((l) => {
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
    l.__typename = "UserGroupUserModel";
    l.modelName = "UserGroupUserModel";
    l.CreatedSource = "migrateUnifi";
    delete l.readGroupsJson;
    delete l.editGroupsJson;
    //console.log(l);
    userGroupUsers.push(l);
  });
  //console.log(userGroupUsers);

  if (metaData.UserGroupUserModel.initialCount !== userGroupUsers.length)
    console.warn(
      `Processed userGroupUsers ${userGroupUsers.length} does not equal expected ${metaData.UserGroupUserModel.initialCount}`
    );
  metaData.UserGroupUserModel.count = userGroupUsers.length;
  metaData.UserGroupUserModel.exportedAt = new Date(Date.now()).toISOString();

  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(userGroupUsers)
  );
};
