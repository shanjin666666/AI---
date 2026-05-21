import { inflate } from 'pako';
import { LyricsLine, LyricsMetadata } from '../types';

// Standard XOR decryption key for Kugou KRC files (16 bytes)
const KRC_XOR_KEY = new Uint8Array([
  64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 50, 59, 85, 44
]);

/**
 * Checks if a byte array contains valid UTF-8 sequences.
 * Very reliable for distinguishing UTF-8 from GBK (CP936) Chinese encodings.
 */
function isValidUTF8(bytes: Uint8Array): boolean {
  let i = 0;
  while (i < bytes.length) {
    const byte = bytes[i];
    if (byte <= 0x7F) {
      i++;
      continue;
    }
    
    let len = 0;
    if ((byte & 0xE0) === 0xC0) len = 2;
    else if ((byte & 0xF0) === 0xE0) len = 3;
    else if ((byte & 0xF8) === 0xF0) len = 4;
    else return false; // Invalid leading byte
    
    if (i + len > bytes.length) return false; // Truncated UTF-8 character
    for (let j = 1; j < len; j++) {
      if ((bytes[i + j] & 0xC0) !== 0x80) return false; // Invalid continuation byte
    }
    i += len;
  }
  return true;
}

/**
 * Decompresses raw zlib (deflate RFC 1950) bytes using pako.
 */
async function decompressZlib(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    const inflated = inflate(bytes);
    return inflated;
  } catch (error) {
    console.error("Pako inflate decompression failed, trying raw inflate:", error);
    // If wrapping headers differ, try raw inflate if needed, but inflate usually handles zlib headers perfectly
    throw error;
  }
}

/**
 * Decodes text bytes with automatic UTF-8 or GBK/GB18030 decoding.
 */
function decodeTextBytes(bytes: Uint8Array): string {
  if (isValidUTF8(bytes)) {
    return new TextDecoder('utf-8').decode(bytes);
  } else {
    // GB18030 is a superset of GBK and GB2312, perfectly parses domestic lyric files
    return new TextDecoder('gb18030').decode(bytes);
  }
}

/**
 * Parses unencrypted KRC files or standard LRC files into structured LyricsLine format.
 * - Standard LRC: [01:23.45]Lyric Line Content
 * - Kugou plain-text KRC line structure: [12345,3400]Line of lyrics OR [12345,3400]<0,500,0>Syllable <500,600,0>word2 ...
 * @param text The raw string content of the lyrics file
 * returns sorted LyricsLine array
 */
export function parseLyrics(text: string): { lines: LyricsLine[], meta: LyricsMetadata } {
  const lines = text.split(/\r?\n/);
  const result: LyricsLine[] = [];
  const meta: LyricsMetadata = {};

  // LRC metadata tag pattern: [key:value]
  const metaRegex = /^\[([a-zA-Z]+):(.+)\]$/;

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;

    // Check for LRC metadata tags (e.g. [ar:Artist], [ti:Title], [by:Lyricist], [al:Album])
    const metaMatch = line.match(metaRegex);
    if (metaMatch) {
      const key = metaMatch[1].toLowerCase();
      const value = metaMatch[2].trim();
      if (value) {
        meta[key] = value;
      }
      continue;
    }

    // 1. Check KRC/Millisecond format: [start_ms,duration]Line text
    // Example: [10500,3400]<0,400,0>hello <400,300,0>world
    const krcMatch = line.match(/^\[(\d+),(\d+)\](.*)$/);
    if (krcMatch) {
      const startTimeMs = parseInt(krcMatch[1], 10);
      const rawText = krcMatch[3];
      // Strip syllable tags like <0,100,0> or <100,200,0> and keep only textual content
      const cleanText = rawText.replace(/<[^>]*>/g, '').trim();
      
      // If we have text or it's an empty line representing an instrumental/pause
      result.push({
        time: startTimeMs / 1000,
        text: cleanText || "♪"
      });
      continue;
    }

    // 2. Check Standard LRC format: [01:23.45]Line text or [01:23]Line text
    // Also captures multiple timestamp mappings e.g. [01:23.45][02:34.56]Text
    const timeTags: number[] = [];
    let lrcText = line;
    const lrcRegex = /\[(\d+):(\d+(?:\.\d+)?)\]/g;
    let match;
    
    // Extract all time tags from this line
    while ((match = lrcRegex.exec(line)) !== null) {
      const mins = parseInt(match[1], 10);
      const secs = parseFloat(match[2]);
      timeTags.push(mins * 60 + secs);
      // Remove the matched tag from our remaining text
      lrcText = lrcText.replace(match[0], '');
    }

    if (timeTags.length > 0) {
      const cleanText = lrcText.replace(/<[^>]*>/g, '').trim();
      for (const time of timeTags) {
        result.push({
          time,
          text: cleanText || "♪"
        });
      }
      continue;
    }

    // 3. Fallback check for tags without minutes e.g [12.34]
    const shortTagMatch = line.match(/^\[(\d+(?:\.\d+)?)\](.*)$/);
    if (shortTagMatch) {
      const time = parseFloat(shortTagMatch[1]);
      const cleanText = shortTagMatch[2].replace(/<[^>]*>/g, '').trim();
      result.push({
        time,
        text: cleanText || "♪"
      });
    }
  }

  // Sort chronologically just in case tags are out of order
  result.sort((a, b) => a.time - b.time);

  // If we couldn't parse anything with timestamps, check if it's plaintext
  if (result.length === 0 && lines.length > 0) {
    // Treat as simple chronological lines distributed across 2-minute default track time
    const cleanLines = lines.map(l => l.trim()).filter(l => l && !l.startsWith('['));
    if (cleanLines.length > 0) {
      const interval = 120 / cleanLines.length; // spread evenly across 120s
      return {
        lines: cleanLines.map((text, i) => ({
          time: i * interval,
          text
        })),
        meta
      };
    }
  }

  return { lines: result, meta };
}

/**
 * Reads a File of any lyric type (.lrc, .krc, .txt), decrypts/decompresses if needed,
 * auto-detects English/Chinese encodings, and parses it into LyricsLine[].
 */
export async function parseLyricsFromFile(file: File): Promise<{ lines: LyricsLine[], meta: LyricsMetadata }> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    
    // Check if it is Kugou's proprietary KRC encrypted file
    // Starts with "krc1" (bytes: 107, 114, 99, 49)
    const isEncryptedKRC = bytes.length >= 4 && 
                           bytes[0] === 107 && 
                           bytes[1] === 114 && 
                           bytes[2] === 99 && 
                           bytes[3] === 49;
    
    let plainText = '';
    
    if (isEncryptedKRC) {
      // 1. Decrypt bytes (XOR sequence with static 16-element key, skipping original 4 signature bytes)
      const encryptedSlice = bytes.slice(4);
      const decryptedBytes = new Uint8Array(encryptedSlice.length);
      for (let i = 0; i < encryptedSlice.length; i++) {
        decryptedBytes[i] = encryptedSlice[i] ^ KRC_XOR_KEY[i % 16];
      }
      
      try {
        // 2. Decompress zlib deflate format
        const decompressedBytes = await decompressZlib(decryptedBytes);
        // 3. Decode binary as text (GBK/UTF-8 support auto-detected)
        plainText = decodeTextBytes(decompressedBytes);
      } catch (decompressionError) {
        console.warn("Zlib decompression failed for KRC file, trying plaintext fallback:", decompressionError);
        plainText = decodeTextBytes(decryptedBytes);
      }
    } else {
      // Normal plain-text LRC/KRC file: decode directly
      plainText = decodeTextBytes(bytes);
    }
    
    return parseLyrics(plainText);
  } catch (error) {
    console.error("Failed to read or parse lyric file:", error);
    return { lines: [], meta: {} };
  }
}

