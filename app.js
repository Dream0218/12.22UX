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
  $('record').textContent = live ? '停止录音' : '开始录音';
  $('recordStatus').textContent = live ? '录音中' : done ? '录音完成，可试听' : '等待录音';
  let message = '开始后靠近麦克风说话<br>最短6s，最长60s';
  if (live) message = elapsed < 6 ? '再说'+(6-Math.floor(elapsed))+'秒即可达成最低录音时长' : '已达到最低录音时长，可停止录音';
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
      clearInterval(timer);
      stream.getTracks().forEach(t=>t.stop());
      if(discard || !chunks.length || elapsed<6) return reset();
      const blob = new Blob(chunks,{type:recorder.mimeType});
      audio = new Audio(URL.createObjectURL(blob));
      audio.ontimeupdate = audio.onplay = audio.onpause = audio.onended = render;
      state = 'completed'; render();
    };
    recorder.start(); started = performance.now(); state = 'recording';
    if(topic < 0) topic = 0;
    timer = setInterval(()=>{
      elapsed = Math.min(60,(performance.now()-started)/1000);
      if(elapsed>=60) stop(false);
      render();
    },100);
  } catch {
    stream?.getTracks().forEach(t=>t.stop());
    alert('请检查麦克风连接，并允许浏览器使用麦克风后重试');
  } finally { $('record').disabled = false; render(); }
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
$('redo').onclick = reset;
function fill(id, names, selected) {
  $(id).replaceChildren(...names.map(name => new Option(name, name)));
  if (names.includes(selected)) $(id).value = selected;
}
function loadDistricts(selected) {
  fill('district', areas[$('province').value][$('city').value], selected);
  $('applyArea').disabled = !$('district').value;
}
function loadCities(city, district) {
  fill('city', Object.keys(areas[$('province').value]), city);
  loadDistricts(district);
}
$('province').onchange = () => loadCities();
$('city').onchange = () => loadDistricts();
$('choose').onclick = () => {
  const [province, city, district] = $('answer').value.split(' ');
  fill('province', Object.keys(areas), province);
  loadCities(city, district);
  $('picker').showModal();
};
$('dismiss').onclick = () => $('picker').close();
$('applyArea').onclick = () => {
  $('answer').value = [$('province').value, $('city').value, $('district').value].join(' ');
  $('picker').close();
  render();
};
$('prompt').onclick = ()=>{ topic = (topic+1)%topics.length; render(); };
$('play').onclick = async ()=>{
  if(!audio) return;
  if(!audio.paused) audio.pause();
  else try { await audio.play(); } catch { alert('试听失败，请重试'); }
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
  $('success').showModal();
};
$('success').onclose = () => {
  sent = true;
  render();
  $('redo').focus({preventScroll:true});
};
$('help').onclick = () => $('rules').showModal();
$('back').onclick = ()=>history.back();
render();
