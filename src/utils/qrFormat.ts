/**
 * Formats the default plain-text student QR payload.
 * Exact required format: Name: {STUDENT_NAME} ID: {STUDENT_ID}
 */
export function formatStudentQrContent(
  studentName: string,
  studentId: string
): string {
  const cleanName = (studentName || '').trim().replace(/\s+/g, ' ');
  const cleanId = (studentId || '').trim();
  return `Name: ${cleanName} ID: ${cleanId}`;
}
