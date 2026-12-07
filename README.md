# Hội trường Trading 3D — Bản Multiplayer (Milestone M1)

Bản multiplayer thật của hội trường trading 3D, dựng độc lập với bản Single Test trên Muse.
Một server Node + Colyseus phục vụ **cả web tĩnh lẫn websocket trên cùng 1 cổng**, tối đa **20 người**
cùng vào một sảnh: thấy nhau di chuyển, xem chung 3 màn hình chart live, giao dịch paper chung
một tài khoản, và xem cùng 3 NPC nhân viên làm việc (mô phỏng chạy phía server).

## Có gì trong milestone này

- **Sảnh 3D (Three.js)**: góc nhìn thứ 3, sân khấu + 3 màn hình lớn (XAUUSD, EURUSD, BTCUSD — nến **M15**),
  khu họp với ghế ngồi được, khu cafe phía tây, lounge sàn nâng phía đông, cửa sổ cảnh núi,
  kho dụng cụ cố định. Neo phong cách 60% gỗ ấm/kem — 30% xám chất liệu — 10% xanh/đỏ Binance + đèn ấm.
- **Multiplayer (Colyseus)**: tên hiển thị hỏi khi vào (lưu `localStorage`), avatar + bảng tên,
  nội suy chuyển động cho người chơi khác, trạng thái idle/run/sit đồng bộ.
- **Chart live phía server**: server lấy giá 1 lần rồi broadcast — BTC từ Binance Vision,
  EURUSD từ Kraken, XAUUSD spot từ Swissquote + lịch sử PAXG (Binance Vision) dịch theo chênh lệch spot.
  Nến M15 gộp phía server, gửi cho client mỗi 5 giây; màn hình vẽ đường entry của vị thế đang mở
  (xanh lá khi đang lãi, đỏ khi đang lỗ).
- **Paper trading dùng chung, tính phía server**: bất kỳ ai bật **Pro mode** (toggle trong panel,
  *chưa có mật khẩu — đây là placeholder, sẽ thay bằng phân quyền theo tài khoản ở phase auth*)
  đều đặt/đóng lệnh được; vị thế + PnL + equity hiển thị cho tất cả.
  - Quy ước vàng (cứng): **0,01 lot = 1 oz → giá chạy $1 = $1 PnL ở 0,01 lot** (1 lot = 100 oz).
  - EURUSD: 1 lot = 100.000 đơn vị. BTCUSD: 1 lot = 1 BTC. Tài khoản paper bắt đầu $10.000.
- **3 NPC nhân viên** (bảng tên "NPC", đồng phục tối): máy trạng thái chạy phía server —
  nghỉ ngồi ghế cafe ngẫu nhiên 9–20s → đi tay không vào kho lấy dụng cụ → làm việc → về kho cất
  dụng cụ → nghỉ. 5 route (lau sàn, chùi ghế, lau kính, tưới cây, lau bàn); mỗi route là tập con
  ngẫu nhiên 1..toàn bộ mục tiêu của loại đó trong sảnh, thứ tự ngẫu nhiên; một route bị cấm chọn
  lại trong 2 lượt chọn tiếp theo trên toàn sảnh; 2 NPC không bao giờ chạy cùng route. Tốc độ đi 1,55 m/s.

**Ngoài phạm vi M1** (làm ở phase sau): đăng nhập email, bind Telegram, phân quyền Admin/Pro thật,
Admin Panel + Change Log.

## Cấu trúc thư mục

```
trading-hall-multiplayer/
├── package.json
├── deploy.sh               # cài đặt + systemd trên Ubuntu ARM
├── server/
│   ├── index.js            # HTTP (web tĩnh) + Colyseus cùng cổng
│   ├── hallRoom.js         # phòng "hall": người chơi, lệnh paper, PnL, tick 1Hz
│   ├── feed.js             # lấy giá + gộp nến M15 (Binance Vision / Kraken / Swissquote)
│   ├── npcSim.js           # máy trạng thái 3 NPC + luật chọn route
│   └── layout.js           # tọa độ sảnh dùng chung (ghế, bàn, cửa sổ, cây, kho...)
├── client/
│   ├── index.html
│   ├── style.css
│   └── main.js             # Three.js: dựng sảnh, avatar, màn hình chart, panel trade
└── test/
    └── test-multiplayer.js # test tự động 2 client (npm run test:mp)
```

## Chạy thử ở máy local

```bash
npm install
npm start            # http://localhost:2567
npm run test:mp      # test tự động: 2 client thấy nhau, nến 3 mã, NPC, PnL vàng
```

## Deploy lên Oracle Cloud Always Free

### Giả định về VM

- Oracle Cloud Always Free, máy ARM **2 OCPU / 12GB RAM**, Ubuntu (22.04/24.04 ARM64 đều được).
- Chọn **home region Singapore** lúc đăng ký tài khoản (không đổi được sau này) cho gần Việt Nam.
- Server này rất nhẹ: 20 người + feed + NPC dùng xa mới tới giới hạn máy free.

### Các bước

1. Tạo VM Ubuntu trên Oracle Cloud, tải mã nguồn này lên VM (scp/git), `cd` vào thư mục dự án.
2. Chạy: `bash deploy.sh`
   Script sẽ: cài Node 20 → copy code vào `/opt/trading-hall` → `npm install` → tạo systemd service
   `trading-hall` → mở cổng trên ufw/iptables → khởi động service.
3. **Mở cổng 2567/TCP ở phía Oracle** (bắt buộc, deploy.sh không làm thay được):
   OCI Console → Networking → Virtual Cloud Networks → Security Lists (hoặc NSG của VM)
   → thêm Ingress Rule: Source `0.0.0.0/0`, Protocol TCP, Destination Port `2567`.
4. Gửi link cho bạn bè: `http://<IP-PUBLIC-CUA-VM>:2567/`
   Mỗi người mở link, nhập tên hiển thị là vào sảnh chung ngay.

### Vận hành

```bash
sudo systemctl status trading-hall    # xem trạng thái
sudo systemctl restart trading-hall   # khởi động lại
sudo systemctl stop trading-hall      # dừng
journalctl -u trading-hall -f         # xem log trực tiếp
```

Đổi cổng: sửa `PORT` trong `/etc/systemd/system/trading-hall.service` rồi
`sudo systemctl daemon-reload && sudo systemctl restart trading-hall`
(nhớ mở cổng mới trong Security List).

### Lưu ý bảo mật / việc để sau

- Bản test đầu chạy **HTTP thuần, chưa có HTTPS** — chỉ nên chia sẻ trong nhóm bạn bè tin cậy.
  Bước tiếp theo nên làm: gắn domain + HTTPS (Caddy reverse proxy tự cấp chứng chỉ Let's Encrypt,
  hoặc Cloudflare Tunnel) rồi chuyển websocket sang `wss://`. Client đã tự chọn `ws/wss` theo
  giao thức của trang nên chỉ cần cấu hình phía proxy.
- Pro mode hiện **không có mật khẩu** (placeholder M1): ai vào sảnh cũng bật được và đặt lệnh
  paper. Tiền là tiền ảo nên rủi ro chỉ là bạn bè nghịch lệnh của nhau; phân quyền thật sẽ đi
  cùng phase đăng nhập.
- Oracle có thể thu hồi máy Always Free bị coi là idle trong thời gian dài; server này có feed giá
  chạy liên tục nên mức sử dụng thực tế cao hơn ngưỡng idle thông thường, nhưng hãy sao lưu thư mục
  dự án định kỳ cho chắc.

## Điều khiển trong sảnh

- **WASD / phím mũi tên**: di chuyển (trên điện thoại: joystick ảo góc trái).
- **Kéo chuột / vuốt**: xoay camera góc nhìn thứ 3.
- **E hoặc nút "Ngồi"**: ngồi vào ghế/ghế đôn/sofa khi đứng gần; bấm lại để đứng dậy.
- Panel bên phải: bật **Pro mode** → chọn mã, nhập lot → BUY/SELL; đóng lệnh trong danh sách vị thế.
