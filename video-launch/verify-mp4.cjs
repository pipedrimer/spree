const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ffmpeg = 'C:/Users/User/.gemini/antigravity/brain/0cd0a6a5-f1e4-4028-830b-3e70794680c2/scratch/motion-video/node_modules/ffmpeg-static/ffmpeg.exe';
const ffprobe = 'C:/Users/User/.gemini/antigravity/brain/0cd0a6a5-f1e4-4028-830b-3e70794680c2/scratch/motion-video/node_modules/ffprobe-static/bin/win32/x64/ffprobe.exe';
const mp4 = 'C:/Users/User/.gemini/antigravity/scratch/spree/SPREE-Launch-30s.mp4';
const outSheet = 'C:/Users/User/.gemini/antigravity/scratch/spree/video-launch/renders/final_verify_sheet.png';

const stat = fs.statSync(mp4);
console.log('File size:', (stat.size / 1048576).toFixed(2), 'MB');

const probe = execFileSync(ffprobe, [
  '-v', 'error',
  '-show_entries', 'format=duration,bit_rate:stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,sample_rate,channels',
  '-of', 'json',
  mp4,
]).toString();
console.log(probe);

// Audio volume check on final muxed MP4
try {
  execFileSync(ffmpeg, ['-i', mp4, '-af', 'volumedetect', '-f', 'null', '-'], { stdio: 'pipe' });
} catch (err) {
  // ffmpeg writes stats to stderr even on exit 0; handled below
}
const volOut = execFileSync(ffmpeg, ['-i', mp4, '-af', 'volumedetect', '-f', 'null', 'NUL'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
// Capture stderr via spawnSync
const { spawnSync } = require('child_process');
const volRes = spawnSync(ffmpeg, ['-i', mp4, '-af', 'volumedetect', '-f', 'null', 'NUL'], { encoding: 'utf8' });
const volLines = (volRes.stderr || '').split(/\r?\n/).filter((l) => /mean_volume|max_volume/i.test(l));
console.log('Audio volumedetect:\n' + volLines.join('\n'));

// Extract 3x4 contact sheet across the full 30s rendered MP4 (every 2.5s)
execFileSync(ffmpeg, [
  '-y', '-i', mp4,
  '-vf', "fps=1/2.5,scale=640:-1,drawtext=text='%{pts\\:hms}':x=10:y=10:fontsize=24:fontcolor=0xB8FF57:box=1:boxcolor=black@0.8,tile=3x4",
  '-frames:v', '1',
  outSheet,
], { stdio: 'pipe' });
console.log('Saved final verification contact sheet:', outSheet);
