// 1. CẤU HÌNH HỆ THỐNG
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxOrCF-LUn2aohKL8SvviBatRN6uYwt7KZKJmS0jWBxyQ7iAfMa6JYGQKSxn-G3q3xs/exec';
const MAX_FILE_SIZE = 25 * 1024 * 1024; // Giới hạn 25 MB / tệp

// 2. LẤY CÁC PHẦN TỬ TỪ HTML
const container = document.querySelector('.container');
const form = document.getElementById('uploadForm');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const submitBtn = document.getElementById('submitBtn');
const statusDiv = document.getElementById('status');

// Hàm chuyển sang trang trắng khi hết hạn
let classDeadlines = {};
const studentClassSelect = document.getElementById('studentClass');

function updateDeadlineUI() {
  const uploadFormEl = document.getElementById('uploadForm');
  const statusEl = document.getElementById('status');
  const expiredNotice = document.getElementById('expiredNotice');
  const expiredText = document.getElementById('expiredText');

  const k4 = classDeadlines['Kid 4'];
  const k5 = classDeadlines['Kid 5'];

  // Trường hợp cả 2 lớp đều đã hết hạn
  if (k4 && k4.isExpired && k5 && k5.isExpired) {
    if (uploadFormEl) uploadFormEl.style.display = 'none';
    if (statusEl) statusEl.style.display = 'none';
    if (expiredText) {
      expiredText.textContent = 'Cổng nộp bài của cả 2 lớp hiện đã đóng. Em vẫn có thể bấm sang mục "Xem nhận xét".';
    }
    if (expiredNotice) expiredNotice.style.display = 'block';
    return;
  }

  // Trường hợp chọn từng lớp cụ thể
  const selected = studentClassSelect ? studentClassSelect.value : '';
  const info = classDeadlines[selected];

  if (selected && info && info.isExpired) {
    if (expiredText) {
      expiredText.textContent = `Lớp ${selected} đã hết hạn nộp bài lúc ${info.deadlineText}. Em vẫn có thể bấm sang mục "Xem nhận xét".`;
    }
    if (expiredNotice) expiredNotice.style.display = 'block';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = `Lớp ${selected} đã hết hạn`;
    }
  } else {
    if (expiredNotice) expiredNotice.style.display = 'none';
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Nộp bài ngay';
    }
  }
}

if (studentClassSelect) {
  studentClassSelect.addEventListener('change', updateDeadlineUI);
}

// 3. KIỂM TRA HẠN NỘP TỪ GOOGLE SHEETS NGAY KHI MỞ WEB
async function checkDeadlineFromServer() {
  try {
    const res = await fetch(SCRIPT_URL);
    const data = await res.json();
    if (data && data.deadlines) {
      classDeadlines = data.deadlines;
      updateDeadlineUI();
    }
  } catch (err) {
    console.error('Không kiểm tra được hạn nộp:', err);
  }

  requestAnimationFrame(() => {
    if (container) container.classList.add('show');
  });
}

checkDeadlineFromServer();

// 4. HIỂN THỊ DANH SÁCH TỆP KHI CHỌN
fileInput.addEventListener('change', () => {
  const files = Array.from(fileInput.files);
  if (files.length === 0) {
    fileInfo.textContent = 'Dung lượng tối đa: 25 MB / tệp';
    fileInfo.style.color = '#64748b';
    return;
  }

  let hasOversize = false;
  const details = files.map(f => {
    const sizeMB = (f.size / (1024 * 1024)).toFixed(2);
    if (f.size > MAX_FILE_SIZE) hasOversize = true;
    return `${f.name} (${sizeMB} MB)`;
  });

  fileInfo.textContent = `Đã chọn ${files.length} tệp: ` + details.join(', ');
  fileInfo.style.color = hasOversize ? '#b91c1c' : '#64748b';
});

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result.split(',')[1]);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

// 5. XỬ LÝ NỘP NHIỀU TỆP LẦN LƯỢT
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const files = Array.from(fileInput.files);
  if (files.length === 0) return;

  const oversizeFile = files.find(f => f.size > MAX_FILE_SIZE);
  if (oversizeFile) {
    showStatus(`Tệp "${oversizeFile.name}" vượt quá 25 MB! Vui lòng nén nhỏ tệp hoặc cắt ngắn video.`, 'error');
    return;
  }

  const studentName = document.getElementById('studentName').value.trim();
  const studentClass = document.getElementById('studentClass').value.trim();

  submitBtn.disabled = true;
  submitBtn.textContent = 'Đang tải bài lên...';

  try {
    let lastTime = '';

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      showStatus(`Đang tải tệp ${i + 1}/${files.length}: <b>${file.name}</b>... Vui lòng không tắt trình duyệt.`, 'loading');

      const startPercent = Math.round(((i + 0.15) / files.length) * 100);
      statusDiv.style.setProperty('--progress', `${startPercent}%`);

      const base64Data = await readFileAsBase64(file);

      const payload = {
        studentName: studentName,
        studentClass: studentClass,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileData: base64Data
      };

      const response = await fetch(SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      if (result.status !== 'success') {
        throw new Error(result.message);
      }
      lastTime = result.time;
      const donePercent = Math.round(((i + 1) / files.length) * 100);
      statusDiv.style.setProperty('--progress', `${donePercent}%`);
    }

    showStatus(`Đã nộp thành công cả ${files.length} tệp lúc ${lastTime}!`, 'success');
    form.reset();
    fileInfo.textContent = 'Dung lượng tối đa: 25 MB / tệp';
    fileInfo.style.color = '#64748b';
  } catch (err) {
    showStatus('Không thể nộp bài: ' + err.message, 'error');
    console.error(err);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Nộp bài ngay';
  }
});

function showStatus(message, type) {
  statusDiv.innerHTML = message;
  statusDiv.className = type;
  statusDiv.style.display = 'block';
}

function initStars() {
  const starsContainer = document.getElementById('stars');
  if (!starsContainer) return;

  const isMobile = window.innerWidth < 480;
  const normalCount = isMobile ? 30 : 55;
  const sparkleCount = isMobile ? 10 : 20; // Tăng số lượng sao 4 cánh
  const starColors = ['#ffffff', '#fef9c3', '#e0f2fe'];

  starsContainer.innerHTML = '';

  // 1. Tạo sao tròn nhỏ rải đều bầu trời
  for (let i = 0; i < normalCount; i++) {
    const star = document.createElement('div');
    star.className = 'star';

    const size = Math.random() * 2 + 1.2;
    const color = starColors[Math.floor(Math.random() * starColors.length)];

    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    star.style.left = `${Math.random() * 100}%`;
    star.style.top = `${Math.random() * 92 + 4}%`;
    star.style.background = color;
    star.style.boxShadow = `0 0 ${size * 2.5}px ${color}`;
    star.style.setProperty('--duration', `${(Math.random() * 2.5 + 1.5).toFixed(2)}s`);
    star.style.setProperty('--delay', `${(Math.random() * 3).toFixed(2)}s`);

    starsContainer.appendChild(star);
  }

  // 2. Tạo sao 4 cánh lấp lánh (chia đều 60% ở vùng trời cao, 40% ở vùng dưới)
  for (let i = 0; i < sparkleCount; i++) {
    const star = document.createElement('div');
    star.className = 'star sparkle';

    const size = Math.random() * 6 + 8; // Kích thước 8px - 14px cho rõ nét
    const isHighSky = i < sparkleCount * 0.6;
    const topPos = isHighSky
      ? Math.random() * 42 + 8   // Vùng trời cao (8% - 50%, ngay dưới dải đèn)
      : Math.random() * 42 + 50; // Vùng trời dưới (50% - 92%)

    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    star.style.left = `${Math.random() * 94 + 3}%`;
    star.style.top = `${topPos}%`;
    star.style.setProperty('--duration', `${(Math.random() * 2 + 1.4).toFixed(2)}s`);
    star.style.setProperty('--delay', `${(Math.random() * 3).toFixed(2)}s`);

    starsContainer.appendChild(star);
  }
}

initStars();

// 6. HIỆU ỨNG GIÁNG SINH (DẢI ĐÈN & TUYẾT RƠI)
function initChristmasLights() {
  const lightsContainer = document.getElementById('christmasLights');
  if (!lightsContainer) return;

  const width = window.innerWidth;
  const startY = 8;
  const sag = width < 480 ? 48 : 95; // Độ võng của dây đèn
  const colors = ['bulb-red', 'bulb-gold', 'bulb-green', 'bulb-blue'];
  const bulbCount = Math.max(9, Math.floor(width / 58));

  lightsContainer.innerHTML = '';

  // 1. Vẽ dây điện vòng cung bằng SVG
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'lights-wire');
  svg.setAttribute('viewBox', `0 0 ${width} 130`);
  svg.setAttribute('preserveAspectRatio', 'none');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', `M 0,${startY} Q ${width / 2},${sag} ${width},${startY}`);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', '#1e293b');
  path.setAttribute('stroke-width', '2.5');
  svg.appendChild(path);
  lightsContainer.appendChild(svg);

  // 2. Treo bóng đèn dọc theo đường cong Bezier bậc 2
  for (let i = 1; i <= bulbCount; i++) {
    const t = i / (bulbCount + 1);
    const x = t * width;
    const y = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * sag + t * t * startY;

    const bulb = document.createElement('div');
    bulb.className = `light-bulb ${colors[(i - 1) % colors.length]}`;
    bulb.style.left = `${x}px`;
    bulb.style.top = `${y + 3}px`;
    // Tạo tốc độ và độ trễ ngẫu nhiên để các bóng đèn lắc lệch nhịp tự nhiên
    bulb.style.setProperty('--sway-duration', `${(Math.random() * 2 + 2.8).toFixed(2)}s`);
    bulb.style.setProperty('--sway-delay', `${(-Math.random() * 3).toFixed(2)}s`);
    lightsContainer.appendChild(bulb);
  }
}

function initSnowfall() {
  const canvas = document.getElementById('snowCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);

  const flakeCount = width < 480 ? 50 : 100;
  const flakes = Array.from({ length: flakeCount }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: Math.random() * 7 + 5, // Tăng kích thước tuyết (từ 2.5px đến 7px)
    speedY: Math.random() * 1.2 + 0.5,
    swayAmp: Math.random() * 0.6 + 0.2,
    swayOffset: Math.random() * Math.PI * 2,
    opacity: Math.random() * 0.5 + 0.45
  }));

  function draw() {
    ctx.clearRect(0, 0, width, height);

    for (const f of flakes) {
      f.y += f.speedY;
      f.swayOffset += 0.015;
      f.x += Math.sin(f.swayOffset) * f.swayAmp;

      if (f.y > height + f.r) {
        f.y = -f.r;
        f.x = Math.random() * width;
      }
      if (f.x > width + f.r) f.x = -f.r;
      if (f.x < -f.r) f.x = width + f.r;

      // Tạo hiệu ứng đậm trong tâm rồi mờ dần ra xung quanh
      const gradient = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      gradient.addColorStop(0, `rgba(255, 255, 255, ${f.opacity})`);
      gradient.addColorStop(0.45, `rgba(255, 255, 255, ${f.opacity * 0.55})`);
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();
    }

    requestAnimationFrame(draw);
  }

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initChristmasLights();
  });

  draw();
}

initChristmasLights();
initSnowfall();

// --- XỬ LÝ CHUYỂN TAB & TRA CỨU NHẬN XÉT ---
const btnTabSubmit = document.getElementById('btnTabSubmit');
const btnTabFeedback = document.getElementById('btnTabFeedback');
const tabSubmit = document.getElementById('tabSubmit');
const tabFeedback = document.getElementById('tabFeedback');
const feedbackForm = document.getElementById('feedbackForm');
const searchBtn = document.getElementById('searchBtn');
const feedbackResult = document.getElementById('feedbackResult');

btnTabSubmit.addEventListener('click', () => {
  btnTabSubmit.classList.add('active');
  btnTabFeedback.classList.remove('active');
  tabSubmit.classList.add('active');
  tabFeedback.classList.remove('active');
});

btnTabFeedback.addEventListener('click', () => {
  btnTabFeedback.classList.add('active');
  btnTabSubmit.classList.remove('active');
  tabFeedback.classList.add('active');
  tabSubmit.classList.remove('active');
});

feedbackForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('searchName').value.trim();
  const className = document.getElementById('searchClass').value.trim();

  searchBtn.disabled = true;
  searchBtn.textContent = 'Đang tìm...';
  showFeedback('Đang tra cứu nhận xét của em...', 'loading');

  try {
    const url = `${SCRIPT_URL}?action=getFeedback&name=${encodeURIComponent(name)}&className=${encodeURIComponent(className)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.status === 'found') {
      const html = `
        <div class="feedback-meta">
          <strong>${escapeHtml(data.studentName)}</strong> (Lớp ${escapeHtml(data.studentClass)})<br>
          Nộp lúc: ${escapeHtml(data.time)}
        </div>
        <div class="feedback-body"><strong>Nhận xét của giáo viên:</strong><br>${escapeHtml(data.feedback)}</div>
      `;
      showFeedback(html, 'feedback-card');
    } else if (data.status === 'pending') {
      showFeedback(
        `Đã tìm thấy bài nộp của <b>${escapeHtml(data.studentName)}</b> (nộp lúc ${escapeHtml(data.time)}), nhưng giáo viên chưa cập nhật nhận xét. Em quay lại kiểm tra sau nhé!`,
        'loading'
      );
    } else {
      showFeedback(escapeHtml(data.message), 'error');
    }
  } catch (err) {
    showFeedback('Có lỗi kết nối khi tra cứu. Vui lòng thử lại.', 'error');
    console.error(err);
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = 'Xem nhận xét';
  }
});

function showFeedback(html, type) {
  feedbackResult.innerHTML = html;
  feedbackResult.className = type;
  feedbackResult.style.display = 'block';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}