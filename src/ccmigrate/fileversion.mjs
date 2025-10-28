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

const FILENAME = "zzzFileVersion.json";

export const executeSQLStream = async (sql, event, content) => {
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
        totalRows += rowsToProcess.length;
        await processRows(event, rowsToProcess, content);
        console.log(`executeSQLStream.totalRows=${totalRows}...`);
        rowsToProcess = [];
        request.resume();
      }
    });
    request.on("done", async (result) => {
      if (rowsToProcess.length) {
        await processRows(event, rowsToProcess, content);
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

const processRows = async (event, rowsToProcess, content) => {
  const companyId = event.companyId;
  try {
    for (let i = 0; i < rowsToProcess.length; i++) {
      let l = rowsToProcess[i];
      const NOW = Date.now();
      const NOWSTR = new Date(NOW).toISOString();

      l.id = l.FileVersionId;
      l.companyId = companyId;
      l.readGroups = [`-${companyId}`];
      l.editGroups = [`-${companyId}`];
      l.createdAt = NOWSTR;
      l.updatedAt = NOWSTR;
      //l._createdBy = "migrateUnifi";
      l._lastChangedAt = NOW;
      //l._lastChangedBy = "migrateUnifi";
      l._version = 1;
      l.__typename = "FileVersion";

      content[l.id] = l;
    }
  } catch (e) {
    console.error(e);
  }
};

export const getFileVersionCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.FileVersions v join dbo.FileRevisions r on r.FileRevisionId = v.FileRevisionId join dbo.Files f on r.FileId = f.FileId where f.IsActive = 1 and f.RepositoryNumber = ${event.RepositoryNumber} and v.IsBaseVersion=1`
    );
    console.log("fileversion", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migrateFileVersions = async (event, metaData) => {
  //console.log("migrateContent");

  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );

  let content = {};
  //sql, event, content, companyTag
  await executeSQLStream(
    `select v.*, f.FileId, r.RevitYear, r.RevisionNumber from dbo.FileVersions v join dbo.FileRevisions r on r.FileRevisionId = v.FileRevisionId join dbo.Files f on r.FileId = f.FileId where f.IsActive = 1 and f.RepositoryNumber = ${event.RepositoryNumber}  and v.IsBaseVersion=1`,
    event,
    content
  );
  const size = Object.keys(content).length;
  if (metaData.FileVersion.initialCount !== size)
    console.warn(
      `Processed fileVersions ${size} does not equal expected ${metaData.FileVersion.initialCount}`
    );
  metaData.FileVersion.count = size;
  metaData.FileVersion.exportedAt = new Date(Date.now()).toISOString();
  console.log("file version size", size);
  try {
    await saveToS3(
      `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
      JSON.stringify(Object.values(content))
    );
  } catch (e) {
    console.log(e);
  }
  //}
};
