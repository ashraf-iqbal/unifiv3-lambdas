# CCMigrate Lambda Function

AWS Lambda function for migrating company content and data from a legacy system.

## Description

This Lambda function handles the migration of various data types including:
- Libraries
- Tags
- Content (ContentV2)
- User Groups and Users
- Files, File Versions, and File Revisions
- Preview Images
- Saved Search configurations

## Features

- **Database Migration**: Migrates data from MSSQL database to target system
- **S3 Integration**: Uploads migrated data and metadata to S3 buckets
- **Parallel Processing**: Uses Promise.all for efficient batch processing
- **Metadata Tracking**: Generates comprehensive migration metadata

## Dependencies

- `@aws-sdk/client-lambda`: AWS Lambda client for invoking other Lambda functions
- `@aws-sdk/client-s3`: AWS S3 client for file operations
- `mssql`: Microsoft SQL Server client for database operations

## Environment Variables

The following environment variables must be set:

- `DB_USER`: Database username
- `DB_PASS`: Database password
- `DB_NAME`: Database name
- `DB_HOST`: Database host
- `S3_BUCKET`: S3 bucket name for file storage

## Usage

### Local Development

#### Prerequisites
- Node.js 18.x or higher
- npm or yarn package manager
- AWS CLI configured with appropriate credentials
- Access to the MSSQL database (VPN/network access if required)

#### Setup

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd ccmigrate-lambda
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Create a `.env` file in the root directory:
   ```env
   DB_USER=your_database_username
   DB_PASS=your_database_password  
   DB_NAME=your_database_name
   DB_HOST=your_database_host
   S3_BUCKET=your-s3-bucket-name
   AWS_REGION=us-west-2
   ```

4. **Test the function locally:**
   
   **Quick connection tests:**
   ```bash
   # Test database connection
   npm run test-db
   
   # Test S3 connection
   npm run test-s3
   ```

   **Full function testing:**
   ```bash
   # Run with default test data
   node test-local.mjs
   
   # Test specific repository
   node test-local.mjs --repo=123 --company="Test Company"
   
   # Look up repositories for a company
   node test-local.mjs --lookup --company="Acme Corp"
   
   # Dry run (shows what would be migrated)
   node test-local.mjs --repo=123 --dry-run
   
   # Show all available options
   node test-local.mjs --help
   ```

#### Building for Deployment

**AWS Lambda Deployment Options:**

**Option A: Include node_modules (Recommended for AWS Lambda)**
- ✅ Faster Lambda cold starts
- ✅ No dependency installation during deployment
- ❌ Larger zip file size
- **Use case**: Production AWS Lambda deployment

**Option B: Include package.json only**
- ✅ Smaller zip file
- ❌ AWS Lambda cannot install dependencies at runtime
- **Use case**: Development/testing only

1. **First-time setup:**
   ```bash
   # Remove any private npm registry config if present
   mv .npmrc .npmrc.backup  # (if .npmrc exists)
   
   # Install all dependencies and generate package-lock.json
   npm install
   ```

2. **Create deployment package:**
   ```bash
   # AWS Lambda deployment (includes node_modules)
   npm run deploy  # Builds dependencies and creates function.zip
   ```

3. **Alternative build methods:**
   ```bash
   # Development package (package.json only, no node_modules)
   npm run package-dev
   
   # Clean build from scratch
   npm run clean
   npm run build    # Install production dependencies
   npm run package  # Create zip with node_modules
   
   # CI build (requires package-lock.json)
   npm run build-ci
   npm run package
   ```

### Lambda Event Structure

The function expects an event object with the following structure:

```json
{
  "RepositoryNumber": 123,
  "companyId": "company-uuid",
  "companyName": "Company Name",
  "getRepositoryNumber": false
}
```

For repository lookup:
```json
{
  "companyName": "Company Name",
  "getRepositoryNumber": true
}
```

## File Structure

- `index.mjs`: Main Lambda handler
- `utils.mjs`: Utility functions for S3, SQL, and Lambda operations
- `content.mjs`: Content migration logic
- `file.mjs`: File migration logic
- `fileversion.mjs`: File version migration logic
- `filerevision.mjs`: File revision migration logic
- `libraries.mjs`: Library migration logic
- `tags.mjs`: Tag migration logic
- `users.mjs`: User migration logic
- `usergroups.mjs`: User group migration logic
- `usergroupusers.mjs`: User group association migration logic
- `previewimages.mjs`: Preview image migration logic
- `savedsearch.mjs`: Saved search configuration migration logic
- `savedsearchgroup.mjs`: Saved search group migration logic

## Local Testing & Debugging

### Running Individual Migrations

You can test individual migration functions:

```bash
# Test database connection
node -e "
import { executeSQL } from './utils.mjs';
executeSQL('SELECT 1 as test').then(r => console.log('DB Connected:', r))
.catch(e => console.error('DB Error:', e));
"

# Test S3 connection  
node -e "
import { saveToS3 } from './utils.mjs';
saveToS3('test/connection.txt', 'test content')
.then(() => console.log('S3 Connected'))
.catch(e => console.error('S3 Error:', e));
"
```

### Debugging Tips

1. **Enable verbose logging:**
   Add `console.log` statements in your code for debugging

2. **Test with sample data:**
   Use a small `RepositoryNumber` for initial testing

3. **Check AWS permissions:**
   Ensure your AWS credentials have the required permissions

## Troubleshooting

### npm install gets stuck or fails

**Problem:** The project may contain a `.npmrc` file configured for Autodesk's internal registry.

**Solution:**
```bash
# Rename or remove the .npmrc file to use public npm registry
mv .npmrc .npmrc.backup

# Then install normally
npm install
```

### Package-lock.json missing error

**Problem:** `npm run build-ci` fails because no package-lock.json exists.

**Solution:**
```bash
# Generate package-lock.json first
npm install

# Then use the CI build
npm run build-ci

# Or use the regular build command
npm run build
```

## Deployment

### AWS Lambda Deployment

1. **Create the deployment package:**
   ```bash
   npm run deploy
   ```
   This creates `lambda_package/function.zip` ready for upload - it does NOT deploy to AWS.

2. **Deploy to AWS:**

   **Option A: Using npm script (requires AWS CLI configured):**
   ```bash
   npm run deploy-aws  # Updates existing Lambda function
   ```

   **Option B: Manual AWS CLI deployment:**
   ```bash
   # Create Lambda function (first time)
   aws lambda create-function \
     --function-name ccmigrate \
     --runtime nodejs18.x \
     --role arn:aws:iam::YOUR_ACCOUNT:role/lambda-execution-role \
     --handler index.handler \
     --zip-file fileb://lambda_package/function.zip \
     --timeout 900 \
     --memory-size 512

   # Update existing function
   aws lambda update-function-code \
     --function-name ccmigrate \
     --zip-file fileb://lambda_package/function.zip
   ```

3. **Deploy using AWS Console:**
   - Upload `lambda_package/function.zip` to AWS Lambda console
   - Set handler to `index.handler`
   - Configure environment variables
   - Set appropriate timeout (15 minutes recommended)
   - Configure VPC settings if database requires it

## AWS Permissions Required

- Lambda: `lambda:InvokeFunction`
- S3: `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`
- VPC: Access to database subnet (if database is in VPC)

## Security Notes

### Environment Variables
All sensitive configuration is handled via environment variables:
- Database credentials (`DB_USER`, `DB_PASS`, etc.)
- S3 bucket name (`S3_BUCKET`)
- AWS credentials (via IAM roles or AWS CLI configuration)

### Files Excluded from Git
The following files are automatically ignored by Git:
- `.npmrc` - May contain registry credentials
- `.env` - Local environment variables
- `node_modules/` - Dependencies
- `lambda_package/` - Build artifacts

### Before Committing
Always verify no secrets are committed:
```bash
# Check what will be committed
git status
git diff --cached

# Search for potential secrets
grep -r "password\|secret\|key" --exclude-dir=node_modules .
```

## License

ISC