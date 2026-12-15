// Tên dễ hiểu của từng loại sự kiện robot gửi về
const NAMES: Record<string, string> = {
  FALL_DETECTED: "Phát hiện té ngã",
  FALL_UNANSWERED: "Té ngã, không bấm hủy (đã nhắn SMS)",
  FALL_ROBOT_SILENT: "Té ngã rồi mất liên lạc với robot (server đã báo Zalo)",
  FALL_CANCELLED: "Té ngã, người dùng đã bấm hủy",
  SOS_BUTTON: "Bấm nút SOS trên robot",
  MEDICATION_TAKEN: "Đã uống thuốc",
  MEDICATION_NOT_CONFIRMED: "Chưa xác nhận uống thuốc",
  VOICE_SOS: "Cầu cứu bằng giọng nói",
  SYSTEM_START: "Robot khởi động",
  VOICE_EMERGENCY: "Cảnh báo giọng nói",
  DATABASE_SEEDED: "Đồng bộ dữ liệu",
  MODE_CHANGED: "Đổi chế độ hoạt động"
};

export const alertName = (type: string) => NAMES[type] ?? "Thông báo an toàn";

/** Nét mặt của An hợp với từng loại sự kiện */
export function alertFace(type: string, severity?: string): number {
  if (type === "MEDICATION_TAKEN") return 18;
  if (type === "FALL_CANCELLED") return 10;
  if (type === "SYSTEM_START") return 11;
  return severity === "CRITICAL" || severity === "WARNING" ? 15 : 4;
}
