import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// A4 in PostScript points (72 per inch), which is what expo-print's page size means.
const A4 = { width: 595, height: 842 };

/**
 * Renders the book to a PDF and opens the share sheet (save to Files, AirDrop, mail, print…).
 * Returns false when this device can't share files.
 */
export async function exportBook(html: string, fileName: string): Promise<boolean> {
  const { uri } = await Print.printToFileAsync({ html, ...A4 });
  // Give the file a readable name instead of expo-print's random one.
  const source = new File(uri);
  const named = new File(Paths.cache, fileName);
  if (named.exists) named.delete();
  source.move(named);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(named.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: fileName,
  });
  return true;
}
