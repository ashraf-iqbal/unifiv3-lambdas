import {
  invoke,
  saveToS3,
  executeSQL,
  deleteObject,
  getFromS3,
} from "./utils.mjs";
import { randomUUID } from "crypto";

const FILENAME = "zzzPreviewImages.json";

export const getPreviewImageCount = async (event) => {
  try {
    const sql = `select count(*) as _count from dbo.PreviewImagesView pi 
      JOIN dbo.FileRevisionPreviewImages frpi ON frpi.PreviewImageId = pi.PreviewImageId 
      WHERE pi.ImageStatus in (2,3) 
      AND pi.ImageType <> 4 
      AND frpi.RepositoryNumber= ${event.RepositoryNumber}
      AND pi.ImageStatus in (2,3)
      AND pi.ImageType <> 4`;
    const res = await executeSQL(sql);
    console.log("previewsimages", res.recordset[0]._count);
    return res.recordset[0]._count;
  } catch (e) {
    console.error(e);
  }
};

export const migratePreviewImages = async (event, metaData) => {
  console.log("migratePreviewImages");
  await deleteObject(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`
  );
  const res =
    await executeSQL(`select pi.*, frpi.FileRevisionId, frpi.RepositoryNumber, fr.FileId, fr.RevisionNumber from dbo.PreviewImagesView pi
JOIN dbo.FileRevisionPreviewImages frpi ON frpi.PreviewImageId = pi.PreviewImageId
JOIN dbo.FileRevisions fr on fr.FileRevisionId = frpi.FileRevisionId 
    WHERE pi.ImageStatus in (2,3)
     AND pi.ImageType <> 4
	   AND frpi.RepositoryNumber=${event.RepositoryNumber}
     AND pi.ImageStatus in (2,3)
     AND pi.ImageType <> 4`);
  //console.log(res.result);
  const jsonArr = res.recordset; //JSON.parse(res1.result);

  if (metaData.PreviewImages.initialCount !== jsonArr.length)
    console.warn(
      `Processed images ${jsonArr.length} does not equal expected ${metaData.PreviewImages.initialCount}`
    );
  metaData.PreviewImages.count = jsonArr.length;
  metaData.PreviewImages.exportedAt = new Date(Date.now()).toISOString();

  await saveToS3(
    `${event.RepositoryNumber}/exports/${event.companyId}/${FILENAME}`,
    JSON.stringify(jsonArr)
  );
};
