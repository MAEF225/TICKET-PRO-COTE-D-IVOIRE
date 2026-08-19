const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

async function generateIcons() {
  const svgPath = path.join(__dirname, '../public/icons/ticketpro-icon.svg');
  const outputDir = path.join(__dirname, '../public/icons');

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const svgBuffer = fs.readFileSync(svgPath);

  // Generate 512x512 icon
  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(outputDir, 'icon-512.png'));

  // Generate 192x192 icon
  await sharp(svgBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(outputDir, 'icon-192.png'));

  // Generate 180x180 (Apple Touch Icon)
  await sharp(svgBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(outputDir, 'icon-180.png'));

  // Generate 512x512 Maskable Icon
  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(outputDir, 'maskable-icon-512.png'));

  console.log('✅ Successfully generated PWA PNG icons in public/icons/');
}

generateIcons().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
