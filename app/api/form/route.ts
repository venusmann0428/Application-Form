import formHtml from "../../../private/form/index.html?raw";
import { getDatabase, getSession } from "../_lib/auth";
import { filterApplicantFormShell } from "../_lib/form-visibility";

const stageOneScript = String.raw`
(function(){
  function clearCard(card){
    card.querySelectorAll('input').forEach(function(input){
      if(input.type==='range'){input.value='3'}else if(input.type==='checkbox'||input.type==='radio'){input.checked=false}else{input.value=''}
    });
    card.querySelectorAll('select').forEach(function(select){select.selectedIndex=0});
    card.querySelectorAll('textarea').forEach(function(area){area.value=''});
    card.querySelectorAll('.range-value').forEach(function(value){value.textContent='良好'});
  }
  function renumberCards(list,title){
    list.querySelectorAll(':scope > .repeat-card').forEach(function(card,index){
      var heading=card.querySelector('.repeat-card-head > b');if(heading)heading.textContent=title+' '+(index+1);
    });
  }
  document.addEventListener('click',function(event){
    var addCard=event.target.closest('.add-card');
    if(addCard){
      var list=document.getElementById(addCard.dataset.target);var source=list.querySelector('.repeat-card');var clone=source.cloneNode(true);clearCard(clone);
      clone.querySelectorAll('.remove-card').forEach(function(button){button.remove()});
      var positionList=clone.querySelector('.position-list');if(positionList){while(positionList.children.length>1)positionList.lastElementChild.remove()}
      var remove=document.createElement('button');remove.type='button';remove.className='text-btn remove-card';remove.textContent='删除';clone.querySelector('.repeat-card-head').appendChild(remove);
      list.appendChild(clone);renumberCards(list,addCard.dataset.title);return;
    }
    var removeCard=event.target.closest('.remove-card');
    if(removeCard){var parentList=removeCard.closest('.repeat-list');var add=parentList.nextElementSibling;removeCard.closest('.repeat-card').remove();renumberCards(parentList,add.dataset.title);return}
    var addRole=event.target.closest('.add-role');
    if(addRole){var roleList=addRole.parentElement.querySelector('.position-list');var role=roleList.querySelector('.position-row').cloneNode(true);clearCard(role);roleList.appendChild(role);return}
    var removeRole=event.target.closest('.remove-role');
    if(removeRole){var roles=removeRole.closest('.position-list');if(roles.children.length>1){removeRole.closest('.position-row').remove()}return}
  });
  var levels=['入门','基础','良好','熟练','精通'];
  document.addEventListener('input',function(event){if(event.target.matches('.range-field input[type="range"]')){event.target.closest('.range-field').querySelector('.range-value').textContent=levels[Number(event.target.value)-1]}});
  document.addEventListener('change',function(event){
    if(event.target.matches('.compliance-select')){
      var details=document.getElementById(event.target.dataset.details);var active=event.target.value==='Yes';details.classList.toggle('show',active);
      details.querySelectorAll('input,select,textarea').forEach(function(field){field.required=active});
    }
  });
  var photoInput=document.getElementById('photoInput');var photoPreview=document.getElementById('photoPreview');
  if(photoInput&&photoPreview){photoInput.addEventListener('change',function(){var file=photoInput.files&&photoInput.files[0];if(!file)return;var reader=new FileReader();reader.onload=function(e){photoPreview.innerHTML='<img alt="照片预览">';photoPreview.querySelector('img').src=e.target.result};reader.readAsDataURL(file)})}
  function setupSignaturePad(canvasId,helpId,clearId){
    var canvas=document.getElementById(canvasId);var help=document.getElementById(helpId);var clear=document.getElementById(clearId);if(!canvas||!clear)return;var ctx=canvas.getContext('2d');var drawing=false,hasSignature=false;
    function fitCanvas(){var ratio=Math.max(window.devicePixelRatio||1,1);var rect=canvas.getBoundingClientRect();if(rect.width<1)return;var old=hasSignature&&canvas.width?canvas.toDataURL():'';canvas.width=rect.width*ratio;canvas.height=140*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.lineWidth=2.2;ctx.lineCap='round';ctx.strokeStyle='#1f2937';if(old){var img=new Image();img.onload=function(){ctx.drawImage(img,0,0,rect.width,140)};img.src=old}}
    function point(e){var r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
    canvas.addEventListener('pointerdown',function(e){drawing=true;hasSignature=true;canvas.setPointerCapture(e.pointerId);var p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);help.style.display='none'});
    canvas.addEventListener('pointermove',function(e){if(!drawing)return;var p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke()});canvas.addEventListener('pointerup',function(){drawing=false});canvas.addEventListener('pointercancel',function(){drawing=false});
    clear.addEventListener('click',function(){ctx.clearRect(0,0,canvas.width,canvas.height);hasSignature=false;help.style.display='block'});window.addEventListener('resize',fitCanvas);if(window.ResizeObserver){new ResizeObserver(fitCanvas).observe(canvas.parentElement)}fitCanvas();
  }
  setupSignaturePad('applicationSignaturePad','applicationSignatureHelp','clearApplicationSignature');
})();`;

function secureAssetLinks(html: string) {
  return html
    .replaceAll('src="logo.jpg"', 'src="/logo.jpg"')
    .replace(/src="assets\/([^"]+)"/g, (_, file: string) => `src="/api/form-asset?path=${encodeURIComponent(`assets/${file}`)}"`)
    .replace(/href="attachments\/([^"]+)"/g, (_, file: string) => `href="/api/form-asset?path=${encodeURIComponent(`attachments/${file}`)}"`);
}

function stageOneOnly(html: string) {
  return filterApplicantFormShell(html, false)
    .replace(/\s*<script src="assets\/[^"]+"><\/script>/g, "")
    .replace(/<script>[\s\S]*?<\/script>/, `<script>${stageOneScript}</script>`)
    .replace("预览接受聘书后的第二步 →", "提交职位申请")
    .replace("正式版本提交后由 HR 安排面试；此预览不会保存资料。", "提交后由人力资源部跟进申请进度，资料会自动安全储存。")
    .replace("grid-template-columns:repeat(3,minmax(0,1fr))", "grid-template-columns:repeat(2,minmax(0,1fr))");
}

export async function GET(request: Request) {
  const session = await getSession(request, "applicant");
  if (!session || session.role !== "applicant") return new Response("请先验证身份", { status: 401 });
  const application = await getDatabase().prepare("SELECT stage1_submitted_at, stage2_open FROM applications WHERE email = ?").bind(session.email).first<{ stage1_submitted_at: string | null; stage2_open: number }>();
  if (!application) return new Response("找不到申请记录", { status: 404 });
  const stageTwoAvailable = Boolean(application.stage1_submitted_at && application.stage2_open);
  const html = stageTwoAvailable ? secureAssetLinks(filterApplicantFormShell(formHtml, true)) : stageOneOnly(formHtml);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
