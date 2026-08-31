const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOADS = path.join(__dirname, '..', 'uploads');

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function makeUpload(subdir) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(UPLOADS, subdir);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = (file.originalname.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      cb(null, `${stamp}.${ext}`);
    },
  });
  return multer({
    storage,
    limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB
    fileFilter: (req, file, cb) => {
      if (!ALLOWED.has(file.mimetype)) return cb(new Error('Only image files are allowed (jpg, png, webp, gif).'));
      cb(null, true);
    },
  });
}

const uploadAvatar = makeUpload('avatars');
const uploadBranchPhoto = makeUpload('branches');
const uploadAreaPhoto = makeUpload('areas');
const uploadClusterPhoto = makeUpload('clusters');

module.exports = { uploadAvatar, uploadBranchPhoto, uploadAreaPhoto, uploadClusterPhoto, UPLOADS };
