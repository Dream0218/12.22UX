const $ = id => document.getElementById(id);
const topics = ['用家乡话说说晚上吃什么，别透露地名哦。','用家乡话跟朋友打个招呼吧。','说说小时候最喜欢的一道菜。'];
const format = n => String(Math.floor(n)).padStart(2,'0');
let state = 'idle', topic = -1, elapsed = 0, started = 0, timer, recorder, discard, audio, sent = false, warningUntil = 0;
const track = document.querySelector('.track');

function render() {
  const live = state === 'recording', done = state === 'completed';
  document.body.dataset.state = state;
  $('seconds').textContent = format(elapsed);
  $('cancel').hidden = !live;
  $('redo').hidden = !done;
  $('record').hidden = done;
  $('record').textContent = live ? '结束录音' : '开始录音';
  $('recordStatus').textContent = live ? '录音中' : done ? '录音完成，可试听' : '等待录音';
  let message = '开始后靠近麦克风说话<br>最短6s，最长60s';
  if (live) message = elapsed < 6 ? '再说'+(6-Math.floor(elapsed))+'秒即可达成最低录音时长' : '已达到最低录音时长，可随时结束录音<br>最长可录制60秒哦～';
  if (live && performance.now()<warningUntil) message = '至少录满6秒，请继续说话';
  if (done) message = '录音已完成，可在我的录音中试听<br>或点击下方按钮清空重录';
  $('message').innerHTML = message;
  $('prompt').firstChild.textContent = topics[topic] || '不知道说什么？点我看看';
  $('prompt').classList.toggle('expanded',topic >= 0);
  const ready = done && !!$('answer').value.trim() && !sent;
  $('send').disabled = !ready;
  $('send').classList.toggle('ready',ready);
  $('send').textContent = sent ? '已模拟发送' : ready ? '确认发送' : done ? '还差一步，请设置家乡答案' : live ? '录音中，请完成录音' : '请先录制一段乡音';
  $('answerLabel').textContent = $('answer').value || '点击选择答案';
  $('choose').classList.toggle('selected', !!$('answer').value);
  $('play').disabled = !done;
  const position = audio?.currentTime || 0;
  const ratio = done ? Math.min(1,position/elapsed) : 0;
  $('time').textContent = format(position)+'s/'+format(done ? elapsed : 0)+'s';
  $('progress').style.width = ratio*100+'%';
  $('knob').style.left = 'calc('+ratio*100+'% - '+(2+12*ratio)+'rem)';
  $('play').classList.toggle('playing',!!audio && !audio.paused);
  $('play').ariaLabel = audio && !audio.paused ? '暂停' : '试听';
}

function reset() {
  if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); audio = null; }
  state = 'idle'; elapsed = 0; topic = -1; sent = false; warningUntil = 0;
  $('answer').value = ''; render();
}

async function start() {
  $('record').disabled = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({audio:true});
    recorder = new MediaRecorder(stream);
    const chunks = [];
    discard = false;
    recorder.ondataavailable = event => { if(event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      stopMeter();
      clearInterval(timer);
      stream.getTracks().forEach(t=>t.stop());
      if(discard || !chunks.length || elapsed<6) return reset();
      const blob = new Blob(chunks,{type:recorder.mimeType});
      audio = new Audio(URL.createObjectURL(blob));
      audio.ontimeupdate = audio.onplay = audio.onpause = audio.onended = render;
      state = 'completed'; render();
    };
    recorder.start(); started = performance.now(); state = 'recording';
    startMeter(stream);
    if(topic < 0) topic = 0;
    timer = setInterval(()=>{
      elapsed = Math.min(60,(performance.now()-started)/1000);
      if(elapsed>=60) stop(false);
      render();
    },100);
  } catch {
    stream?.getTracks().forEach(t=>t.stop());
    showNotice('请检查麦克风连接，并允许浏览器使用麦克风后重试');
  } finally { $('record').disabled = false; render(); }
}

function openDialog(dialog) {
  dialog.showModal();
  // offsetTop gives the resting position independently of the animated scale.
  dialog.style.setProperty('--pop-origin-y', (window.innerHeight / 2 - dialog.offsetTop) + 'px');
}

function showNotice(message) {
  $('noticeText').textContent = message;
  if (!$('notice').open) openDialog($('notice'));
}

function stop(cancelled) {
  if(recorder?.state !== 'recording') return;
  elapsed = Math.min(60,(performance.now()-started)/1000);
  if(!cancelled && elapsed<6) { warningUntil = performance.now()+900; render(); return; }
  discard = cancelled;
  clearInterval(timer); recorder.stop();
}
$('record').onclick = ()=>state==='idle' ? start() : stop(false);
$('cancel').onclick = ()=>stop(true);
$('redo').onclick = () => {
  audio?.pause();
  openDialog($('clearTake'));
};
$('keepTake').onclick = () => $('clearTake').close();
$('confirmClear').onclick = () => {
  $('clearTake').close();
  reset();
  $('record').focus({preventScroll:true});
};
const wheelValues = {};
for (const wheel of document.querySelectorAll('.wheels > div')) {
  let origin, suppressClick = false;
  wheel.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    origin = { y: event.clientY, scroll: wheel.scrollTop };
    suppressClick = false;
  });
  wheel.addEventListener('pointermove', event => {
    if (!origin || !(event.buttons & 1)) return;
    const delta = event.clientY - origin.y;
    if (!suppressClick && Math.abs(delta) < 4) return;
    suppressClick = true;
    wheel.setPointerCapture(event.pointerId);
    wheel.style.scrollSnapType = 'none';
    wheel.scrollTop = origin.scroll - delta;
  });
  function finishDrag() {
    origin = null;
    wheel.style.scrollSnapType = '';
  }
  wheel.addEventListener('pointerup', finishDrag);
  wheel.addEventListener('pointercancel', finishDrag);
  wheel.addEventListener('click', event => {
    if (suppressClick) {
      suppressClick = false;
      event.stopImmediatePropagation();
    }
  }, true);
}
function fill(id, names, selected) {
  const wheel = $(id);
  const index = Math.max(0,names.indexOf(selected));
  const items = names.length > 2 ? [...names.slice(-2), ...names, ...names.slice(0,2)] : names;
  const offset = names.length > 2 ? 2 : 0;
  wheel.replaceChildren(...items.map(name => {
    const button = document.createElement('button');
    button.textContent = name;
    return button;
  }));
  const row = wheel.firstElementChild?.offsetHeight || 1;
  function select(i) {
    const changed = wheelValues[id] !== items[i];
    wheelValues[id] = items[i];
    Array.from(wheel.children).forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
    if (changed && id==='province') loadCities();
    if (changed && id==='city') loadDistricts();
    $('applyArea').disabled = !wheelValues.district;
  }
  wheel.scrollTop = (index+offset)*row;
  select(index+offset);
  wheel.onscroll = () => { if ($('picker').open) select(Math.min(items.length-1,Math.max(0,Math.round(wheel.scrollTop/row)))); };
  wheel.onscrollend = () => {
    if (!offset || !$('picker').open) return;
    const canonical = names.indexOf(wheelValues[id])+offset;
    if (Math.abs(wheel.scrollTop-canonical*row)>row) wheel.scrollTop=canonical*row;
  };
  wheel.onclick = event => {
    const i = Array.from(wheel.children).indexOf(event.target);
    if(i>=0){ wheel.scrollTop=i*row; select(i); }
  };
}
function loadDistricts(selected) {
  fill('district',areas[wheelValues.province][wheelValues.city],selected);
}
function loadCities(city,district) {
  fill('city',Object.keys(areas[wheelValues.province]),city);
  loadDistricts(district);
}
$('choose').onclick = () => {
  const [province,city,district] = $('answer').value.split(' ');
  openDialog($('picker'));
  fill('province',Object.keys(areas),province || '北京市');
  loadCities(city || '北京市', district || '东城区');
};
$('dismiss').onclick = () => $('picker').close();
$('applyArea').onclick = () => {
  $('answer').value = [wheelValues.province, wheelValues.city, wheelValues.district].join(' ');
  $('picker').close();
  render();
};
$('prompt').onclick = ()=>{ topic = (topic+1)%topics.length; render(); };
$('play').onclick = async ()=>{
  if(!audio) return;
  if(!audio.paused) audio.pause();
  else try { await audio.play(); } catch { showNotice('试听失败，请重试'); }
};
function seek(e) {
  if(!audio) return;
  const rect = track.getBoundingClientRect();
  audio.currentTime = elapsed*Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
  render();
}
track.onpointerdown = e=>{ if(audio){track.setPointerCapture(e.pointerId); seek(e);} };
track.onpointermove = e=>{ if(track.hasPointerCapture(e.pointerId)) seek(e); };
$('send').onclick = () => {
  if ($('send').disabled || $('success').open) return;
  audio?.pause();
  openDialog($('success'));
};
$('success').onclose = () => {
  sent = true;
  render();
  $('redo').focus({preventScroll:true});
};
$('help').onclick = () => openDialog($('rules'));
$('back').onclick = ()=>history.back();
render();

// Light travels between fixed ticks; the timer text stays upright.
const meter = $('meter');
const ring = document.createElementNS(meter.namespaceURI,'g');
meter.append(ring);
const energy = Array(30).fill(0);
let angle = 0;
function rotateRing(degrees) {
  angle = degrees;
  ring.setAttribute('transform', 'rotate('+degrees+')');
}
const ticks = Array.from({length:30}, (_,i)=>{
  const line = document.createElementNS(meter.namespaceURI,'line');
  line.setAttribute('transform','rotate('+i*12+')');
  line.setAttribute('y1','-44');
  line.setAttribute('y2','-47.5');
  ring.append(line);
  return line;
});
let meterContext, meterFrame;
function paintTick(index, strength) {
  energy[index] = strength;
  const extension = 3.5 * 0.25 * strength;
  const line = ticks[index];
  line.setAttribute('y1', -44 + extension);
  line.setAttribute('y2', -47.5 - extension);
}
function stopMeter(){
  cancelAnimationFrame(meterFrame);
  meterContext?.close().catch(()=>{});
  meterContext = null;
  const lengths = energy.slice();
  const startAngle = angle;
  const endAngle = Math.ceil(angle / 12) * 12;
  const start = performance.now();
  function settle(now) {
    const remaining = Math.pow(Math.max(0, 1 - (now-start)/360), 3);
    rotateRing(remaining ? endAngle + (startAngle-endAngle)*remaining : 0);
    ticks.forEach((_,i)=>paintTick(i,lengths[i]*remaining));
    if (remaining > 0) meterFrame = requestAnimationFrame(settle);
  }
  meterFrame = requestAnimationFrame(settle);
}
function startMeter(stream) {
  cancelAnimationFrame(meterFrame);
  const start = performance.now(), startAngle = angle;
  let last = start, level = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  try {
    const ctx = meterContext = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume().catch(()=>{});
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    function draw(now) {
      const dt = Math.max(0, now-last);
      last = now;
      analyser.getFloatTimeDomainData(samples);
      let power = 0;
      for (const sample of samples) power += sample * sample;
      const db = 10*Math.log10(power/samples.length + 1e-10);
      const target = Math.max(0,Math.min(1,(db+55)/39));
      level += (target-level)*(1-Math.exp(-dt/(target>level ? 45 : 190)));
      const t = (now-start)/1000;
      rotateRing(reduced.matches ? startAngle : startAngle+30*t);
      ticks.forEach((_,i)=>{
        const phase = 2*Math.PI*i/ticks.length;
        const weight = reduced.matches ? 0.55 : 0.68+0.22*Math.sin(3*phase-2*t)+0.1*Math.cos(7*phase+3*t);
        paintTick(i,Math.min(1,level*weight));
      });
      meterFrame = requestAnimationFrame(draw);
    }
    meterFrame = requestAnimationFrame(draw);
  } catch {
    stopMeter();
  }
}
