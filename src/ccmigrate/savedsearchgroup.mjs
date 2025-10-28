import {
    invoke,
    saveToS3,
    getFromS3,
    executeSQL,
    deleteObject,
  } from "./utils.mjs";
  
  const FILENAME = "zzzSavedSearchGroup.json";
  
  export const getSavedSearchGroupCount = async (event) => {
    try {
      const res = await executeSQL(
        `select count(*) _count from dbo.SavedSearchGroup where RepositoryNumber = ${event.RepositoryNumber}`
      );
      console.log("SavedSearchGroup", res.recordset[0]._count);
      return res.recordset[0]._count;
    } catch (e) {
      console.error(e);
    }
  };
  
  export const migrateSavedSearchGroup = async (event, metaData) => {
    console.log("migrateSavedSearchGroup");
    await deleteObject(
      `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
    );
    const res = await executeSQL(
      `select * from dbo.SavedSearchGroup where RepositoryNumber = ${event.RepositoryNumber}`
    );
    //console.log(res.result);
    const jsonArr = res.recordset; //JSON.parse(res1.result);
    //console.log(jsonArr);
    let ss = [];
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
      l.__typename = "SavedSearchGroup";
      l.modelName = "SavedSearchGroup";
      l.CreatedSource = "migrateUnifi";
      delete l.readGroupsJson;
      delete l.editGroupsJson;
      //console.log(l);
      ss.push(l);
    });
    //console.log(ss);
  
    if (metaData.SavedSearchGroup.initialCount !== ss.length)
      console.warn(
        `Processed SavedSearchGroup ${ss.length} does not equal expected ${metaData.SavedSearchGroup.initialCount}`
      );
    metaData.SavedSearchGroup.count = ss.length;
    metaData.SavedSearchGroup.exportedAt = new Date(Date.now()).toISOString();
  
    await saveToS3(
      `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
      JSON.stringify(ss)
    );
  };
  