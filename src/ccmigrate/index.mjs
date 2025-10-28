import { migrateLibraries, getLibrariesCount } from "./libraries.mjs";
import { migrateTags, getTagCount } from "./tags.mjs";
import { migrateContent, getContentCount } from "./content.mjs";
import { migrateUserGroups, getUserGroupCount } from "./usergroups.mjs";
import { migrateFiles, getFileCount } from "./file.mjs";
import { migrateFileVersions, getFileVersionCount } from "./fileversion.mjs";
import { migrateFileRevisions, getFileRevisionCount } from "./filerevision.mjs";
import { migrateUsers, getUserCount } from "./users.mjs";
import {
  migrateSavedSearchConfig,
  getSavedSearchConfigCount,
} from "./savedsearch.mjs";
import {
  migrateSavedSearchGroup,
  getSavedSearchGroupCount,
} from "./savedsearchgroup.mjs";
import {
  migratePreviewImages,
  getPreviewImageCount,
} from "./previewimages.mjs";
import {
  migrateUserGroupUsers,
  getUserGroupUserCount,
} from "./usergroupusers.mjs";
import { saveToS3, executeSQL } from "./utils.mjs";

/*
Collections and associations
Tags and notes
File, File Version and File Revisions
User Groups
S3 Files (Images, Files, Family types ,Type Catalog, Previews Images)
*/

export const getCompanyName = async (event) => {
  try {
    const res = await executeSQL(
      `select CompanyName from dbo.Company where RepositoryNumber = ${event.RepositoryNumber}`
    );
    //console.log(res.recordset[0]._count);
    return res.recordset[0].CompanyName;
  } catch (e) {
    console.error(e);
  }
};
export const getRepositoryNumber = async (event) => {
  try {
    console.log(event);
    const res = await executeSQL(
      "select d.RepositoryNumber , d.Name from Licensing.dbo.DiscoverRepository d join Licensing.dbo.Company l on l.CompanyId = d.CompanyId where l.CompanyName like '" + event.companyName + "%'"
    );
    //console.log(res.recordset);
    return res.recordset;
  } catch (e) {
    console.error(e);
  }
};

export const handler = async (event) => {
  try {
    if (event.getRepositoryNumber){
       return  await getRepositoryNumber(event);
    } else {
      const companyName = await getCompanyName(event);
      const cc = await getContentCount(event);
      const lc = await getLibrariesCount(event);
      const tc = await getTagCount(event);
      const ugc = await getUserGroupCount(event);
      const fc = await getFileCount(event);
      const fvc = await getFileVersionCount(event);
      const frc = await getFileRevisionCount(event);
      const uc = await getUserCount(event);
      const uguc = await getUserGroupUserCount(event);
      const pic = await getPreviewImageCount(event);
      const ssc = await getSavedSearchConfigCount(event);
      const ssg = await getSavedSearchGroupCount(event);
      //console.log(pic);
      let metaData = {
        companyName: companyName,
        repositoryNumber: event.RepositoryNumber,
        companyId: event.companyId,
        processFarm: false,
        TagModel: {
          count: 0,
          initialCount: tc,
          tableName: "TagStringRepository",
          exportedAt: "",
        },
        Libraries: {
          count: 0,
          initialCount: lc,
          tableName: "Library",
          exportedAt: "",
        },
        UserGroupModel: {
          count: 0,
          initialCount: ugc,
          tableName: "UserGroup",
          exportedAt: "",
        },
        UserModel: {
          count: 0,
          initialCount: uc,
          tableName: "User",
          exportedAt: "",
        },
        UserGroupUserModel: {
          count: 0,
          initialCount: uguc,
          tableName: "UserGroupUser",
          exportedAt: "",
        },
        ContentModel: {
          count: 0,
          initialCount: cc,
          tableName: "ContentV2",
          exportedAt: "",
        },
        File: {
          count: 0,
          initialCount: fc,
          tableName: "Files",
          exportedAt: "",
        },
        FileVersion: {
          count: 0,
          initialCount: fvc,
          tableName: "FileVersions",
          exportedAt: "",
        },
        FileRevision: {
          count: 0,
          initialCount: frc,
          tableName: "FileRevisions",
          exportedAt: "",
        },
        PreviewImages: {
          count: 0,
          initialCount: pic,
          tableName: "PreviewImagesView",
          exportedAt: "",
        },
        SavedSearchConfig: {
          count: 0,
          initialCount: ssc,
          tableName: "SavedSearch",
          exportedAt: "",
        },
        SavedSearchGroup: {
          count: 0,
          initialCount: ssg,
          tableName: "SavedSearchGroup",
          exportedAt: "",
        },
      };
      console.log(metaData);
      await migrateTags(event, metaData);
      let promises = [];
      promises.push(migrateLibraries(event, metaData));
      promises.push(migrateUsers(event, metaData));
      promises.push(migrateUserGroups(event, metaData));
      promises.push(migrateUserGroupUsers(event, metaData));
      promises.push(migrateContent(event, metaData));
      promises.push(migrateFiles(event, metaData));
      promises.push(migrateFileVersions(event, metaData));
      promises.push(migrateFileRevisions(event, metaData));
      promises.push(migratePreviewImages(event, metaData));
      promises.push(migrateSavedSearchConfig(event, metaData));
      promises.push(migrateSavedSearchGroup(event, metaData));
      await Promise.all(promises);

      await saveToS3(
        `${event.RepositoryNumber}/exports/${event.companyId}/zzzMetaData.json`,
        JSON.stringify(metaData)
      );

      return 1;
    }
  } catch (e) {
    console.error(e);
    return 0;
  }
};
