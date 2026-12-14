// Bộ 16 quẻ Kinh Dịch cho bot game — DIEGO ĐÃ DUYỆT NGUYÊN VĂN ngày
// 2026-12-14 (file danh-sach-que-bot-game.md) — không sửa một chữ nào.
// Giọng nghiêm túc, không đùa. Tên quẻ giữ nguyên tên Hán-Việt + chữ Hán.
//
// Tỉ lệ CỐ ĐỊNH (Diego chốt 14/12/2026, áp cho CẢ xin quẻ lẫn thắp
// hương của BOT): hiếm 10% / thường 90%, chia đều trong từng nhóm —
// KHÔNG dùng đường cong PnL (đường cong chỉ còn trong SẢNH 3D).
// Xin quẻ: bốc BẬC trước — 10% vào bậc Cát (chọn đều 1 trong 4 quẻ
// Cát, mỗi quẻ 2,5%), 90% vào 12 quẻ còn lại (chọn đều 1 trong 12,
// mỗi quẻ 7,5%).
const FORTUNE_CAT = [
  {
    name: 'Quẻ Càn (乾)',
    tier: 'cat',
    text: 'Thuần dương, thế mạnh đang lên. Thị trường thuận chiều, vào lệnh theo xu hướng với khối lượng đã tính trước — thuận thế thì đi xa, nhưng chớ quên cắt lỗ.',
  },
  {
    name: 'Quẻ Thái (泰)',
    tier: 'cat',
    text: 'Trên dưới giao hòa, thị trường cân bằng mà ấm. Lệnh giữ được, lãi chậm mà chắc — đây là lúc gom dần, không phải lúc đánh lớn một lần.',
  },
  {
    name: 'Quẻ Tấn (晉)',
    tier: 'cat',
    text: 'Mặt trời mọc trên đất, giá tiến lên từng bậc. Vào lệnh theo chiều tăng, chốt lời từng phần khi gặp kháng cự.',
  },
  {
    name: 'Quẻ Ích (益)',
    tier: 'cat',
    text: 'Gió sấm cùng tăng, có lợi thì nên tiến. Hôm nay thuận cho việc mở rộng vị thế — nhưng chỉ tăng khi lệnh cũ đã có lãi.',
  },
];

const FORTUNE_REST = [
  {
    name: 'Quẻ Nhu (需)',
    tier: 'binh',
    text: 'Mây trên trời, mưa chưa xuống — cần chờ đợi. Thị trường chưa rõ hướng, kiên nhẫn quan sát hơn là vào lệnh vội.',
  },
  {
    name: 'Quẻ Hằng (恆)',
    tier: 'binh',
    text: 'Sấm gió lâu dài, bền bỉ mới thắng. Giữ đúng hệ thống, đúng kỷ luật — lợi nhuận đến từ sự lặp lại, không phải một lệnh.',
  },
  {
    name: 'Quẻ Tiết (節)',
    tier: 'binh',
    text: 'Nước trong đầm, biết tiết chế. Hôm nay nên giới hạn khối lượng và số lệnh — tiết chế là cách giữ vốn.',
  },
  {
    name: 'Quẻ Phục (復)',
    tier: 'binh',
    text: 'Sấm dưới đất, quay về điểm bắt đầu. Sau chuỗi thua, thị trường cho cơ hội làm lại — nhưng làm lại bằng luật cũ, không phải bằng lệnh gỡ.',
  },
  {
    name: 'Quẻ Bĩ (否)',
    tier: 'hung',
    text: 'Trên dưới bế tắc, thị trường đi ngang khó chịu. Lệnh vào lúc này dễ bị quét cả hai chiều — đứng ngoài là thượng sách.',
  },
  {
    name: 'Quẻ Kiển (蹇)',
    tier: 'hung',
    text: 'Nước gặp núi, đường đi bị chặn. Xu hướng đang chống lại bạn — cắt lỗ đúng lúc còn hơn giữ lệnh chờ phép màu.',
  },
  {
    name: 'Quẻ Truân (屯)',
    tier: 'hung',
    text: 'Sấm trong nước, khởi đầu gian nan. Thị trường mới biến động mạnh, chưa rõ hướng — chờ sóng yên rồi mới vào.',
  },
  {
    name: 'Quẻ Tụng (訟)',
    tier: 'hung',
    text: 'Trời nước tranh nhau, kiện tụng. Hôm nay phe mua bán tranh chấp dữ dội — giá giật hai chiều, đứng ngoài xem là khôn.',
  },
  {
    name: 'Quẻ Khốn (困)',
    tier: 'daihung',
    text: 'Đầm cạn nước, tiền bị kẹt. Tài khoản đang gồng lỗ thì đừng mở thêm lệnh để gỡ — gỡ vốn bằng lệnh vội chỉ thêm lỗ.',
  },
  {
    name: 'Quẻ Minh Di (明夷)',
    tier: 'daihung',
    text: 'Ánh sáng bị che dưới đất, thị trường tối. Tin xấu đang phủ lên giá — đừng đoán đáy trong lúc chưa có tín hiệu rõ.',
  },
  {
    name: 'Quẻ Đại Quá (大過)',
    tier: 'daihung',
    text: 'Đòn quá nặng, xà nhà cong. Đòn bẩy đang vượt sức chịu của tài khoản — giảm khối lượng ngay, trước khi thị trường bắt bạn trả giá.',
  },
  {
    name: 'Quẻ Bác (剝)',
    tier: 'daihung',
    text: 'Núi trên đất, lột dần từng lớp. Giá đang bị lột từng lớp hỗ trợ, mỗi lần hồi là để rơi tiếp — đừng bắt dao rơi.',
  },
];

const FORTUNE_ALL = [...FORTUNE_CAT, ...FORTUNE_REST];
const FORTUNE_RARE_RATE = 0.10;

// Rút 1 quẻ: bốc bậc trước (10% Cát), rồi chọn đều trong bậc đó.
// rng tiêm được để test gieo hạt (mặc định Math.random).
function drawFortune(rng) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  if (rand() < FORTUNE_RARE_RATE) {
    return FORTUNE_CAT[Math.floor(rand() * FORTUNE_CAT.length)];
  }
  return FORTUNE_REST[Math.floor(rand() * FORTUNE_REST.length)];
}

module.exports = {
  FORTUNE_CAT, FORTUNE_REST, FORTUNE_ALL, FORTUNE_RARE_RATE, drawFortune,
};
