import {
  invoke,
  saveToS3,
  getFromS3,
  executeSQL,
  deleteObject,
} from "./utils.mjs";
const FILENAME = "zzzUserGroupModel.json";

export const getUserGroupCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.UserGroup where RepositoryNumber = ${event.RepositoryNumber}`
    );
    console.log("usergroups", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migrateUserGroups = async (event, metaData) => {
  console.log("migrateUserGroups");
  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );
  const res = await executeSQL(
    `select * from dbo.UserGroup where RepositoryNumber = ${event.RepositoryNumber}`
  );
  //console.log(res.result);
  const jsonArr = res.recordset; //JSON.parse(res1.result);
  //console.log(res);

  /*let jsonArr;
  if (res.S3redirect) {
    console.log("s3 Redirect");
    const s3Redirect = res.S3redirect;
    const fileResult = await getFromS3(s3Redirect.Key, s3Redirect.Bucket);
    jsonArr = JSON.parse(fileResult);
  } else {
    console.log("db result");
    //check for smaller companies .. result may be res.result
    jsonArr = res;
  }*/
  //console.log(jsonArr);
  let userGroups = [];
  const companyId = event.companyId;
  jsonArr.forEach((l) => {
    //console.log(l);
    l.id = l.UserGroupId || l.UsergroupId;
    l.companyId = companyId;
    l.readGroups = [companyId];
    l.editGroups = [`-${companyId}`];
    //l._createdBy = "migrateUnifi";
    //l._lastChangedBy = "migrateUnifi";
    l._lastChangedAt = Date.now();
    l.createdAt = new Date().toISOString();
    l.updatedAt = new Date().toISOString();
    l._version = 1;
    l.__typename = "UserGroupModel";
    l.modelName = "UserGroupModel";
    delete l.readGroupsJson;
    delete l.editGroupsJson;
    //console.log(l);
    userGroups.push(l);
  });
  //console.log(userGroups);

  if (metaData.UserGroupModel.initialCount !== userGroups.length)
    console.warn(
      `Processed user groups ${userGroups.length} does not equal expected ${metaData.UserGroupModel.initialCount}`
    );
  metaData.UserGroupModel.count = userGroups.length;
  metaData.UserGroupModel.exportedAt = new Date(Date.now()).toISOString();

  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(userGroups)
  );
};

/**
 *  // Create admin group
  Item = {
    companyId: company.companyId,
    id: `-${company.companyId}`,
    UsergroupName: "Account admin",
    editGroups: [`-${company.companyId}`],
    readGroups: [`-${company.companyId}`],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    _createdBy: accountUser?.email?.toLowerCase() || "system",
    _lastChangedBy: accountUser?.email?.toLowerCase() || "system",
    _lastChangedAt: Date.now(),
    _version: 1,
    __typename: "UserGroupModel",
    modelName: "UserGroupModel",
    CreatedSource: "v4",
  };
 */
