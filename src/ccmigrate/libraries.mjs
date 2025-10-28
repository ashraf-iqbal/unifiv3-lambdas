import {
  invoke,
  saveToS3,
  getFromS3,
  executeSQL,
  deleteObject,
} from "./utils.mjs";

const FILENAME = "zzzLibraries.json";

export const getLibrariesCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.Library where RepositoryNumber = ${event.RepositoryNumber}`
    );
    console.log("libraries", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migrateLibraries = async (event, metaData) => {
  console.log("migrateLibraries");
  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );
  const res = await executeSQL(
    `select * from dbo.Library where RepositoryNumber = ${event.RepositoryNumber}`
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
  let libraries = [];
  const companyId = event.companyId;
  jsonArr.forEach((l) => {
    l.companyId = companyId;
    //console.log(l);
    l.readGroups = [`-${companyId}`];
    l.editGroups = [`-${companyId}`];
    l.downloadInsertGroups = [`-${companyId}`];
    l.contentRequestUpdateGroups = [`-${companyId}`];
    l.uploadGroups = [`-${companyId}`];
    l.editContentsGroups = [`-${companyId}`];
    l.createdAt = new Date().toISOString();
    l.updatedAt = new Date().toISOString();
    //l._createdBy = "migrateUnifi";
    //l._lastChangedBy = "migrateUnifi";
    l._lastChangedAt = Date.now();
    l._version = 1;
    l.__typename = "Libraries";
    l.modelName = "Libraries";
    l.CreatedSource = "migrateUnifi";
    delete l.readGroupsJson;
    delete l.editGroupsJson;
    //console.log(l);
    libraries.push(l);
  });
  //console.log(libraries);

  if (metaData.Libraries.initialCount !== libraries.length)
    console.warn(
      `Processed libraries ${libraries.length} does not equal expected ${metaData.Libraries.initialCount}`
    );
  metaData.Libraries.count = libraries.length;
  metaData.Libraries.exportedAt = new Date(Date.now()).toISOString();

  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(libraries)
  );
};

/**
 *  const Item = {
    companyId: company.companyId,
    id: AWS.util.uuid.v4(),
    Name: Name,
    description: description,
    CompanyName: company.CompanyName,
    readGroups: [readGroups || `-${company.companyId}`],
    downloadInsertGroups: [downloadInsertGroups],
    contentRequestUpdateGroups: [contentRequestUpdateGroups],
    uploadGroups: [uploadGroups],
    editContentsGroups: [editContentsGroups],
    editGroups: [editGroups || `-${company.companyId}`],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    _createdBy: email,
    _lastChangedBy: email,
    _lastChangedAt: Date.now(),
    _version: 1,
    __typename: "Libraries",
    modelName: "Libraries",
    CreatedSource: "v4",
  };
 */
