import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Writes the .ics file to the cache and opens the share sheet, where Calendar is one of the
 * options (iOS also offers "Add to Calendar" directly for text/calendar files).
 * Returns false when sharing isn't available on this device.
 */
export async function shareCalendarFile(fileName: string, ics: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(ics);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/calendar',
    UTI: 'com.apple.ical.ics',
    dialogTitle: fileName,
  });
  return true;
}
