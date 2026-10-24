import * as Print from 'expo-print';

/** On the web the browser's print dialog opens, where "Save as PDF" is one of the printers. */
export async function exportBook(html: string, _fileName: string): Promise<boolean> {
  await Print.printAsync({ html });
  return true;
}
