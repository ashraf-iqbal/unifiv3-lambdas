import {
  invoke,
  saveToS3,
  executeSQL,
  deleteObject,
  getFromS3,
} from "./utils.mjs";
import { randomUUID } from "crypto";

const FILENAME = "zzzTagModel.json";

export const getTagCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.TagStringRepository where RepositoryNumber = ${event.RepositoryNumber}`
    );
    console.log("tags", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migrateTags = async (event, metaData) => {
  console.log("migrateTags");
  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );
  const res = await executeSQL(
    `select * from dbo.TagStringRepository where RepositoryNumber = ${event.RepositoryNumber}`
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
  let tags = [];
  const companyId = event.companyId;

  jsonArr.forEach((l) => {
    //console.log(l);
    const tagValue = l.Name == "" ? "Not Set" : l.Name;
    const NOW = Date.now();
    const NOWSTR = new Date(NOW).toISOString();
    l.id = randomUUID();
    l.companyId = companyId;
    l.readGroups = [companyId];
    l.editGroups = [`-${companyId}`];
    delete l.readGroupsJson;
    delete l.editGroupsJson;
    l.createdAt = NOWSTR;
    l.tagValue = tagValue;
    l.updatedAt = NOWSTR;
    l._createdBy = "migrateUnifi";
    l._lastChangedAt = NOW;
    l._lastChangedBy = "migrateUnifi";
    l._version = 1;
    l.__typename = "TagModel";
    //console.log(l);
    tags.push(l);
  });
  //console.log(tags);

  if (metaData.TagModel.initialCount !== tags.length)
    console.warn(
      `Processed tags ${tags.length} does not equal expected ${metaData.TagModel.initialCount}`
    );
  metaData.TagModel.count = tags.length;
  metaData.TagModel.exportedAt = new Date(Date.now()).toISOString();

  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(tags)
  );
};

/**
 * {
 "id": "fc8c6870-1456-4196-8379-018306d2fd34",
 "companyId": "13BB43B1-D4D7-43E3-B8F9-AEEBF5C15818",
 "createdAt": "2024-08-23T18:22:26.698Z",
 "editGroups": [
  "-13BB43B1-D4D7-43E3-B8F9-AEEBF5C15818"
 ],
 "readGroups": [
  "13BB43B1-D4D7-43E3-B8F9-AEEBF5C15818"
 ],
 "tagValue": "DOCX",
 "updatedAt": "2024-08-23T18:22:26.698Z",
 "_createdBy": "dan.reid@autodesk.com",
 "_lastChangedAt": 1724437347639,
 "_lastChangedBy": "dan.reid@autodesk.com",
 "_version": 1,
 "__typename": "TagModel"
}
 */
