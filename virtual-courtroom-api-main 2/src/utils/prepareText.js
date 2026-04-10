// utils/prepareText.js

/**
 * Clean content by removing extra whitespace and normalizing text
 * @param {string} text - The text to clean
 * @returns {string} - Cleaned text
 */
function cleanContent(text) {
  return text
    .replace(/\r?\n|\r/g, " ")
    .replace(/\s\s+/g, " ")
    .trim();
}

/**
 * Split content into chunks of specified size
 * @param {string} text - The text to chunk
 * @param {number} size - The size of each chunk (default: 2000)
 * @returns {array} - Array of text chunks
 */
function chunkContent(text, size = 2000) {
  const chunks = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}

module.exports = {
  cleanContent,
  chunkContent,
};
