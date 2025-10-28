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

const FILENAME = "zzzFile.json";

export const executeSQLStream = async (sql, event, content, metaData) => {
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

export const getFileCount = async (event) => {
  try {
    const res = await executeSQL(
      `select count(*) _count from dbo.Files where IsActive = 1 and RepositoryNumber = ${event.RepositoryNumber}`
    );
    console.log("file", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

const processRows = async (event, rowsToProcess, content, companyTags) => {
  const companyId = event.companyId;
  try {
    for (let i = 0; i < rowsToProcess.length; i++) {
      let l = rowsToProcess[i];
      const NOW = Date.now();
      const NOWSTR = new Date(NOW).toISOString();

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
      l.__typename = "File";

      content[l.id] = l;
    }
  } catch (e) {
    console.error(e);
  }
};

export const migrateFiles = async (event, metaData) => {
  //console.log("migrateContent");

  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );

  let content = {};
  //sql, event, content, companyTag
  await executeSQLStream(
    `select * from dbo.Files where IsActive = 1 and RepositoryNumber = ${event.RepositoryNumber}`,
    event,
    content
  );
  const size = Object.keys(content).length;
  if (metaData.File.initialCount !== size)
    console.warn(
      `Processed file ${size} does not equal expected ${metaData.File.initialCount}`
    );
  metaData.File.count = size;
  metaData.File.exportedAt = new Date(Date.now()).toISOString();
  console.log("file size", size);
  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(Object.values(content))
  );
  //}
};
