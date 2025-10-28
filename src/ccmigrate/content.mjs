import {
  //invoke,
  saveToS3,
  deleteObject,
  getFromS3,
  fromDesignProgramValue,
  executeSQL,
  sqlConfig,
} from "./utils.mjs";

import sql from "mssql";
const { connect, Request } = sql;

const FILENAME = "zzzContentModel.json";

export const executeSQLStream = async (
  sql,
  event,
  content,
  companyTags,
  revisions,
  libraries
) => {
  let t0 = Date.now();
  const batchSize = 500;
  //const promises = [];
  await connect(sqlConfig);
  try {
    let totalRows = 0;
    let rowsToProcess = [];
    let done = false;
    const request = new Request();
    request.stream = true;
    request.query(sql);
    request.on("row", async (row) => {
      rowsToProcess.push(row);
      if (rowsToProcess.length >= batchSize) {
        request.pause();
        await processRows(
          event,
          rowsToProcess,
          content,
          companyTags,
          revisions,
          libraries
        );
        totalRows += rowsToProcess.length;
        console.log(`executeSQLStream.totalRows=${totalRows}...`);
        rowsToProcess = [];
        request.resume();
      }
    });
    request.on("done", async (result) => {
      if (rowsToProcess.length) {
        await processRows(
          event,
          rowsToProcess,
          content,
          companyTags,
          revisions,
          libraries
        );
        totalRows += rowsToProcess.length;
      }
      done = true;
    });
    while (!done) {
      await new Promise((r) => setTimeout(r, 1000));
    }
    console.log(
      `Finished executeSQLStream.totalRows=${totalRows}, ${
        (Date.now() - t0) / 1000
      }s`
    );
  } catch (err) {
    console.error(err);
    return err;
  }
};

const applyTags = async (content, companyTags, event, sql) => {
  try {
    const res = await executeSQL(
      `select top 25 TagString from dbo.Tags where FileId = '${content.FileId}' and RepositoryNumber = ${event.RepositoryNumber}`
    );
    const tagResult = res.recordset; //JSON.parse(res.result) || [];
    //console.log(tagResult);
    let tags = "";
    let tagIds = [];
    tagResult.forEach((t) => {
      //console.log(t);
      const tag = companyTags.find((e) => e.Name === t.TagString);
      if (tag) {
        tagIds.push(tag.id);
        tags += t.TagString + ",";
      }
    });
    content.tags = tags.slice(0, -1);
    content.tagIds = tagIds;
  } catch (e) {
    console.log(e);
  }
};

const applyLibraries = async (content, event, libs) => {
  try {
    //let sql = `SELECT l.LibraryId, l.Name FROM dbo.Libraries l INNER JOIN dbo.LibraryFiles lf ON lf.Library_LibraryId = l.LibraryId WHERE lf.File_FileId = '${content.FileId}' AND lf.File_RepositoryNumber = ${event.RepositoryNumber}`;

    //const res = await executeSQL(sql);
    //console.log(res);
    const libraryResult = libs[content.FileId]; //res.recordset; //JSON.parse(res.result) || [];
    //console.log(libraryResult);
    let libraries = "";
    libraryResult.forEach((t) => {
      libraries += t.Name + ",";
    });
    content.libraries = libraries.slice(0, -1);
    content.libraryIds = libraryResult?.map((l) => l.LibraryId) || [];
  } catch (e) {
    console.error(e);
  }
};

const getRevitYear = (revision) => {
  let revitYear;
  try {
    const revitIndex = revision?.ServerPath?.indexOf("Revit");
    //if (fileId === "002658AF-0679-4C1C-A1D9-E42FCFB74930")
    //  console.log("revitIndex", revitIndex);
    revitYear =
      modelName === "FileVersion" && revitIndex > -1
        ? fPath.substring(revitIndex + 5, revitIndex + 9)
        : revision.RevitYear &&
          revision.RevitYear !== "-2" &&
          revision.RevitYear !== -2
        ? revision.RevitYear
        : "0";
    revitYear += "";
    if (!revitYear || revitYear.indexOf("0\\") > -1) revitYear = "0";
    //if (fileId === "002658AF-0679-4C1C-A1D9-E42FCFB74930")
    //  console.log("revitYear", revitYear);
    return `${getBaseFilePath(contentRecord, fileId)}/${revitYear}`;
  } catch (e) {
    console.log("params", fileId, modelName, fPath, revitYear);
    console.error(e);
  }
};

const getLibraries = async (event) => {
  let t0 = Date.now();

  let sql = `SELECT l.LibraryId, l.Name, lf.File_FileId as FileId 
               FROM dbo.Libraries l 
               INNER JOIN dbo.LibraryFiles lf ON lf.Library_LibraryId = l.LibraryId 
              WHERE lf.File_RepositoryNumber = ${event.RepositoryNumber}`;

  await connect(sqlConfig);
  try {
    let done = false;
    let totalRows = 0;
    let libraryRows = {};
    ///let done = false;
    const request = new Request();
    request.stream = true;
    request.query(sql);
    request.on("row", async (row) => {
      if (!libraryRows[row.FileId]) libraryRows[row.FileId] = [];
      libraryRows[row.FileId].push(row);
      totalRows++;
    });
    request.on("done", async (result) => {
      done = true;
      console.log("done", Object.keys(libraryRows).length);
    });
    while (!done) {
      await new Promise((r) => setTimeout(r, 1000));
    }
    console.log(
      `Finished getLibraries.totalRows=${totalRows}, ${
        (Date.now() - t0) / 1000
      }s`
    );
    return libraryRows;
  } catch (e) {
    console.error(e);
  }
};

const getRevisions = async (event) => {
  let t0 = Date.now();

  let sql = `SELECT * FROM dbo.FileRevisionsV2 where RepositoryNumber = ${event.RepositoryNumber}`;

  await connect(sqlConfig);
  try {
    let done = false;
    let totalRows = 0;
    let revisionRows = {};
    ///let done = false;
    const request = new Request();
    request.stream = true;
    request.query(sql);
    request.on("row", async (row) => {
      if (!revisionRows[row.FileId]) revisionRows[row.FileId] = [];
      revisionRows[row.FileId].push(row);
      totalRows++;
    });
    request.on("done", async (result) => {
      done = true;
      console.log("done", Object.keys(revisionRows).length);
    });
    while (!done) {
      await new Promise((r) => setTimeout(r, 1000));
    }
    console.log(
      `Finished getRevisions.totalRows=${totalRows}, ${
        (Date.now() - t0) / 1000
      }s`
    );
    return revisionRows;
  } catch (e) {
    console.error(e);
  }
};
const applyRevisions = async (content, event, revs) => {
  try {
    //let sql = `SELECT * FROM dbo.FileRevisionsV2 where FileId = '${content.FileId}' ORDER BY RevisionNumber DESC`;
    //const res = await executeSQL(sql);
    //console.log(res);
    const revisionResults = revs[content.FileId]; //res.recordset; //JSON.parse(res.result) || [];
    let revisions = [];
    revisionResults.forEach((revision) => {
      revisions.push({
        FileRevisionId: revision.FileRevisionId,
        FileVersionId: revision.FileVersionId,
        RevisionNumber: revision.RevisionNumber,
        //RevitYear: revision.RevitYear,
        RevitYear: fromDesignProgramValue(revision.DesignProgram)?.revitYear,
        revisionModifiedDate: revision.revisionModifiedDate,
        revisionModifiedByUser: revision.revisionModifiedByUser,
        revisionUploadedDate: revision.revisionUploadedDate,
        revisionNotes: revision.revisionNotes,
        DesignProgram: revision.DesignProgram,
        IsBaseVersion: revision.IsBaseVersion,
      });
    });
    //console.log(revisions);
    content.revisions = revisions?.length
      ? JSON.stringify(revisions)
      : content.revisions;
    content.revitYears = [
      ...new Set(
        revisions.map(
          (r) => fromDesignProgramValue(+r.DesignProgram)?.revitYear || -2
        )
      ),
    ].sort();
  } catch (e) {
    console.error(e);
  }
};

const setParameters = async (item) => {
  try {
    if (item.JsonPath) {
      const key = item.JsonPath.replace(
        "production-files.discoverunifi.com",
        ""
      )
        .replace("https://s3.amazonaws.com", "")
        .replace(/\\/g, "/")
        .replace("//", "");
      //console.log(key);
      const revitFile = await getFromS3(key);
      //console.log(revitFile);
      const rawRevitParameters = JSON.parse(revitFile);
      //console.log(rawRevitParameters);
      const revitParameters = {};
      const revitParameterDisplayValues = {};
      const parameterValueMap = {};
      const parameterDisplayValueMap = {};
      let typeNames = "";
      if (rawRevitParameters && rawRevitParameters.Types) {
        typeNames = rawRevitParameters.Types.map((p) => p.Name)
          .slice(0, 1000)
          .join("|");
        //console.log(typeNames);
        for (let t = 0; t < rawRevitParameters.Types.length; t++) {
          const parameterType = rawRevitParameters.Types[t];
          if (parameterType.RevitParameters) {
            parameterType.RevitParameters.forEach((rrp) => {
              if (
                rrp.Name != null &&
                rrp.Value != null &&
                rrp.Value !== "" &&
                rrp.NumericValue !== "0"
              ) {
                //console.log(rrp.Name);
                if (
                  parameterType.RevitParameters.length < 1000 ||
                  (!rrp.Name.startsWith("Admin_Language_") &&
                    !rrp.Name.startsWith("Asset_Description_") &&
                    rrp.Name != "Product Model Number" &&
                    rrp.Name != "Internal Art. No." &&
                    !rrp.Value.includes("http") &&
                    !rrp.Value.includes(parameterType.Name))
                ) {
                  if (!parameterValueMap[rrp.Name])
                    parameterValueMap[rrp.Name] = [];
                  if (
                    rrp.NumericValue &&
                    !parameterValueMap[rrp.Name].find(
                      (e) => e === rrp.NumericValue
                    )
                  ) {
                    parameterValueMap[rrp.Name].push(rrp.NumericValue);
                  }
                  if (!parameterDisplayValueMap[rrp.Name])
                    parameterDisplayValueMap[rrp.Name] = [];
                  if (
                    rrp.Value &&
                    !parameterDisplayValueMap[rrp.Name].find(
                      (e) => e === rrp.Value
                    )
                  ) {
                    const val = rrp?.Value.replace("|", " ").replace('"', "");
                    parameterDisplayValueMap[rrp.Name].push(val);
                  }
                  revitParameters[rrp.Name] = revitParameters[rrp.Name]
                    ? ++revitParameters[rrp.Name]
                    : 1;
                  revitParameterDisplayValues[rrp.Value] =
                    revitParameterDisplayValues[rrp.Value]
                      ? ++revitParameterDisplayValues[rrp.Value]
                      : 1;
                }
              }
            });
          }
        }
        if (Object.keys(revitParameters).length) {
          item.revitParameterNames = Object.keys(revitParameters).join("|");
          item.revitParameterDisplayValues = Object.keys(
            revitParameterDisplayValues
          ).join("|");
          item.typeNames = typeNames;

          let paramValues = Object.values(parameterDisplayValueMap);
          let paramStringValues = [];
          for (let i = 0; i < paramValues.length; i++) {
            paramStringValues.push(JSON.stringify(paramValues[i]));
          }
          item.revitParameterValues = paramStringValues.join("|");
          //console.log(item.revitParameterNames);
          //console.log(item.revitParameterDisplayValues);
          //console.log(item.typeNames);
          //console.log(item.revitParameterValues);
        }
      }
    }
  } catch (e) {
    console.log(`----- ${item.id} (JsonPath=${item.JsonPath}): ${e.message}`);
  }
};

export const getContentCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.ContentV2 where RepositoryNumber = ${event.RepositoryNumber}`
    );
    console.log("content", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

const processRows = async (
  event,
  rowsToProcess,
  content,
  companyTags,
  revisions,
  libraries
) => {
  const companyId = event.companyId;
  try {
    for (let i = 0; i < rowsToProcess.length; i++) {
      let l = rowsToProcess[i];
      const NOW = Date.now();
      const NOWSTR = new Date(NOW).toISOString();
      //let l = jsonArr[i];
      const lTags = l?.tags?.split(",") || [];
      let tagIds = [];
      lTags.forEach((t) => {
        //console.log(t);
        const tag = companyTags.find((e) => e.Name === t);
        if (tag) {
          tagIds.push(tag.id);
        }
      });
      l.tagIds = tagIds;
      //console.log(tagIds);
      let promises = [];
      promises.push(applyTags(l, companyTags, event));
      promises.push(applyLibraries(l, event, libraries));
      promises.push(applyRevisions(l, event, revisions));
      //promises.push(setParameters(l, event));
      await Promise.all(promises);

      l.id = l.FileId;
      l.companyId = companyId;
      l.readGroups = [`-${companyId}`];
      l.editGroups = [`-${companyId}`];
      l.createdAt = NOWSTR;
      l.updatedAt = NOWSTR;
      //l._createdBy = "migrateUnifi";
      l._lastChangedAt = NOW;
      //l._lastChangedBy = "migrateUnifi";
      l._version = 1;
      l.__typename = "ContentModel";

      delete l.readGroupsJson;
      delete l.editGroupsJson;
      delete l.OriginalServerPath;
      delete l.ServerPath;
      delete l.ImageUrl;
      delete l.LocalPath;

      content[l.id] = l;
      //count++;
      //console.log(`${count} of ${jsonArr.length}`);
      //insert processed record ...
      const sql = `declare @id UniqueIdentifier; 
           declare @repoNumber int; 
           set @id = '${l.FileId}'; 
           set @repoNumber = ${event.RepositoryNumber};
           insert into dbo._ProcessedFiles(id, RepositoryNumber, ProcessedDate) (select @id, @repoNumber, getdate() where not exists (select 'x' from dbo._ProcessedFiles pf where pf.id = @id));`;
      //console.log(sql);
      //const res1 = await executeSQL(sql);
    }
  } catch (e) {
    console.error(e);
  }
};

function splitArrayInHalf(arr) {
  const half = Math.ceil(arr.length / 2);
  const firstHalf = arr.slice(0, half);
  const secondHalf = arr.slice(half);
  return [firstHalf, secondHalf];
}

export const migrateContent = async (event, metaData) => {
  //console.log("migrateContent");

  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );

  const tagString = await getFromS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/zzzTagModel.json`
  );
  const companyTags = JSON.parse(tagString);
  const revisions = await getRevisions(event);
  const libraries = await getLibraries(event);
  let content = {};
  //sql, event, content, companyTag
  await executeSQLStream(
    `select * from dbo.ContentV2 where RepositoryNumber = ${event.RepositoryNumber}`,
    event,
    content,
    companyTags,
    revisions,
    libraries
  );
  const size = Object.keys(content).length;
  if (metaData.ContentModel.initialCount !== size)
    console.warn(
      `Processed content ${size} does not equal expected ${metaData.ContentModel.initialCount}`
    );
  metaData.ContentModel.count = size;
  metaData.ContentModel.exportedAt = new Date(Date.now()).toISOString();
  console.log("content size", size);
  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(Object.values(content))
  );

  /*const split = splitArrayInHalf(Object.values(content));
  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/0_${FILENAME}`,
    JSON.stringify(split[0])
  );
  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/1_${FILENAME}`,
    JSON.stringify(split[1])
  );*/
  //}
};
