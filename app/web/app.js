import {cloudFileUrl,createSoftwareLibrary,contentPath} from './software-library.js';
import {createCasting} from './casting.js';
import {formatBytes,storageMeter,transferPanel,fileStatus} from './file-tools.js';
import {renderStudioMirror} from './studio-projects-view.js';
import {ageBadge} from './age.js';
import {startUpdateNotice} from './update-notice.js';
import {openFileBrowser} from './file-browser.js';
import {STAGES,THEMES,escapeHTML as e,today,isDebt,dueLabel,stageLabel,matches,selectDebts,groupProjects,reviewedRole,messageKind,hasAssignedRole,actorWorkloadClass,ACTOR_ROLE_SORTS,sortActorRoles,sortActorProjects,actorProjectWorkload,visibleAcceptedRoles,acceptedHiddenRoles} from './core.js';
const paths={projects:'M3 4h7l2 3h9v14H3Z',debts:'m12 3 10 18H2ZM12 9v5M12 18h.01',sync:'M3 11a9 9 0 0 1 15-6l3 3M21 3v5h-5M21 13a9 9 0 0 1-15 6l-3-3M3 21v-5h5',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3l-1 3-3 1-2 3 2 3-1 3 3 2 3-1 2 4 3-1 1-3 3-1 2-3-2-3 1-3-3-2-3 1-2-4Z',logout:'M9 3H3v18h6M12 12h10m-5-5 5 5-5 5',chevron:'m9 5 7 7-7 7',search:'M21 21l-5-5M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0Z',check:'m5 12 4 4L19 6',close:'m6 6 12 12M18 6 6 18'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]||paths.projects}"/></svg>`;
paths.files='M14 2H5v20h14V7ZM14 2v6h5M8 13h8M8 17h5';
paths.bell='M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4';
paths.vacation='M12 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM5 21h14M8 11h8';
paths.history='M3 4h18v5H3zM5 9v11h14V9M9 13h6M10 3v3M14 3v3';
// Identical 24px outline icon paths to Fundi Voice Studio.
paths.projects='M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z';
paths.studioProjects='M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z';
paths.debts='M12 3 2 21h20L12 3ZM12 9v5M12 18h.01';
paths.history='M3 3h18v5H3zM5 8v13h14V8M10 12h4';
paths.software='M4 4h16v13H4zM8 21h8M12 17v4M8 9l2 2-2 2m5 0h3';
paths.casting='M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8';
const needsCorrection=items=>items.some(role=>role.status==='retake'||role.status==='pickup');
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
let state={authenticated:false,server:'',username:'',view:null,error:'',lastSync:'',busy:false};
const PROJECT_PRIORITIES=[['high','Высокий приоритет'],['normal','Средний приоритет'],['low','Низкий приоритет']];
const collapsedPrioritySections=new Set();
let ui={page:'projects',query:'',filter:'all',roleSort:'default',activate:false,recover:false,theme:'aurora',motion:true,expanded:new Set(),collapsed:new Set()},token='',formBusy=false,lastStatus='';
try{const saved=JSON.parse(localStorage.getItem('fundi-actor-appearance')||'{}');if(THEMES.some(t=>t[0]===saved.theme))ui.theme=saved.theme;if(saved.motion===false)ui.motion=false;if(ACTOR_ROLE_SORTS.some(([id])=>id===saved.roleSort))ui.roleSort=saved.roleSort;
  if(Array.isArray(saved.collapsedPrioritySections))for(const [key] of PROJECT_PRIORITIES){
    if(saved.collapsedPrioritySections.includes(key))collapsedPrioritySections.add(key);
  }
}catch{}
let notificationLimit=50,hiddenTransferId='';

let studioCatalog=null,studioCatalogLoading=false,studioCatalogError='',studioCatalogCheckedAt=0;
let studioMirror={filter:'active',sort:'name',layout:'grid',projectId:'',episodeId:'',roleStatus:'all',roleActor:'all',roleOrder:'original'};
async function loadStudioCatalog(){
  if(!state.authenticated||studioCatalogLoading)return;
  studioCatalogLoading=true;studioCatalogError='';render();
  try{studioCatalog=await api('studio-projects');}
  catch(error){studioCatalogError=error.message||'Не удалось загрузить проекты студии.';}
  finally{studioCatalogLoading=false;studioCatalogCheckedAt=Date.now();if(ui.page==='studioProjects')render();}
}
function renderStudioCatalog(){
  if(studioCatalogLoading&&!studioCatalog)return empty('Загружаем проекты','Получаем актуальные данные из Studio.');
  if(studioCatalogError&&!studioCatalog)return empty('Проекты недоступны',studioCatalogError);
  if(!studioCatalog)return empty('Проекты студии','Синхронизируй Studio и открой вкладку ещё раз.');
  return renderStudioMirror(studioCatalog,{...studioMirror,query:ui.query})+
    (studioCatalogLoading?'<p class="fv-mirror-muted">Обновляем данные…</p>':'')+
    (studioCatalogError?'<p class="fv-mirror-muted">'+e(studioCatalogError)+'</p>':'');
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button||ui.page!=='studioProjects')return;
 if(button.hasAttribute('data-mirror-project')){
   studioMirror.projectId=button.dataset.mirrorProject;studioMirror.episodeId='';
   studioMirror.roleActor='all';studioMirror.roleStatus='all';ui.query='';render();return;
 }
 if(button.hasAttribute('data-mirror-back')){
   studioMirror.projectId='';studioMirror.episodeId='';ui.query='';render();return;
 }
 if(button.dataset.mirrorFilter){studioMirror.filter=button.dataset.mirrorFilter;render();return;}
 if(button.dataset.mirrorLayout){studioMirror.layout=button.dataset.mirrorLayout;render();}
});
document.addEventListener('change',event=>{
 if(ui.page!=='studioProjects')return;
 const input=event.target;if(!input?.dataset)return;
 if(input.hasAttribute('data-mirror-sort'))studioMirror.sort=input.value;
 else if(input.hasAttribute('data-mirror-episode')){studioMirror.episodeId=input.value;studioMirror.roleStatus='all';studioMirror.roleActor='all';}
 else if(input.hasAttribute('data-mirror-role-status'))studioMirror.roleStatus=input.value;
 else if(input.hasAttribute('data-mirror-role-actor'))studioMirror.roleActor=input.value;
 else if(input.hasAttribute('data-mirror-role-order'))studioMirror.roleOrder=input.value;
 else return;
 render();
});

function renderTransferNotice(){document.querySelector('#file-transfer-slot').innerHTML=transferPanel(state.transfer,'actor-',hiddenTransferId);}
const roles=()=>(Array.isArray(state.view?.feed?.roles)?state.view.feed.roles:[]).map(role=>reviewedRole(role,state.view?.reviews||[],state.mailbox?.pending||[]));
const unread=()=>Number(state.mailbox?.unread)||0;
const stamp=value=>value?new Date(value).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Ещё не обновляли';
async function api(route,body){
  const response=await fetch('/api/'+route,{method:body===undefined?'GET':'POST',headers:{'X-Fundi-Key':token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
  const result=await response.json().catch(()=>({error:'Перезапусти Fundi Voice Actor.'}));
  if(!response.ok)throw new Error(result.error||'Не удалось выполнить действие.');return result;
}
function toast(text,error=false){const node=document.createElement('div');node.className='toast'+(error?' error':'');node.textContent=text;document.querySelector('#toasts').append(node);setTimeout(()=>node.remove(),error?9000:4000);}
function appearance(){document.body.dataset.theme=ui.theme;document.body.dataset.motion=ui.motion?'on':'off';}
function vacationDay(value){return value ? new Date(value+'T12:00:00').toLocaleDateString('ru-RU') : 'дата пока неизвестна';}
function vacationView(){
  const unavailable=state.vacationApiAvailable!==true;
  const info=state.vacation||{};
  const v=info.current;
  const history=Array.isArray(info.history)?info.history:[];
  const statuses={active:'В отпуске',planned:'Запланирован',completed:'Завершён',ended:'Вернулся к работе',cancelled:'Отменён'};
  if(unavailable) return `<section class="vacation-panel"><h2>Отпуск</h2><p class="muted">${e(state.vacationError||'Система отпусков пока недоступна. Попробуй обновить приложение.')}</p><button class="btn ghost" data-action="sync">${icon('sync')} Обновить</button></section>`;
  let form='';
  if(!v){
    form=`<section class="vacation-panel"><div class="vacation-icon">${icon('vacation')}</div><h2>Нужен отпуск?</h2><p class="muted">Выбери даты, чтобы руководитель знал, когда тебя не стоит назначать на новые роли. Одобрение не требуется, уже назначенные роли сохранятся.</p>
      <form id="vacation-create-form" class="vacation-form">
      <label>Первый день отпуска<input type="date" name="startDate" value="${today()}" min="${today()}" required></label>
      <label>Последний день<input type="date" name="endDate" min="${today()}" required></label>
      <label class="vacation-indefinite-label"><input type="checkbox" name="indefinite" data-vacation-indefinite> Бессрочно — пока я сам или руководитель не завершит отпуск</label>
      <label>Причина (необязательно, видна только руководителю)<textarea name="reason" maxlength="800" rows="3" placeholder="Можно не заполнять"></textarea></label>
      <button type="submit" class="btn primary">Уйти в отпуск</button></form></section>`;
  }else{
    form=`<section class="vacation-panel"><div class="vacation-icon">${icon('vacation')}</div><h2>${e(statuses[v.status]||v.status)}</h2>
      <p class="muted">С ${e(vacationDay(v.startDate))} ${v.endDate?`по ${e(vacationDay(v.endDate))}`:"· Бессрочно (до ручного завершения)"}. ${v.status==='active'?'Ты сейчас недоступен для новых назначений.':'Отпуск начнётся автоматически в указанную дату.'}</p>
      <form id="vacation-update-form" class="vacation-form">
      <label>Изменить дату возвращения<input type="date" name="endDate" value="${e(v.endDate||'')}" min="${e(v.startDate)}" ${v.endDate?"required":"disabled"}></label>
      <label class="vacation-indefinite-label"><input type="checkbox" name="indefinite" data-vacation-indefinite ${v.endDate?"":"checked"}> Бессрочно — пока я сам или руководитель не завершит отпуск</label>
      <label>Причина (необязательно)<textarea name="reason" maxlength="800" rows="3">${e(v.reason||'')}</textarea></label>
      <button type="submit" class="btn primary">Сохранить изменения</button></form>
      <button type="button" class="btn ghost vacation-end" data-action="vacation-end">${v.status==='planned'?'Отменить отпуск':'Вернуться к работе'}</button></section>`;
  }
  const historyHTML=history.slice(0,30).map(item=>`<div class="vacation-history-item"><strong>${e(statuses[item.status]||item.status)}</strong><small>${e(vacationDay(item.startDate))} — ${item.endDate?e(vacationDay(item.endDate)):"Бессрочно"}</small>${item.reason?`<p>${e(item.reason)}</p>`:''}</div>`).join('');
  return form+`<section class="vacation-panel vacation-history"><h2>История отпусков</h2>${historyHTML||'<p class="muted">Истории отпусков пока нет.</p>'}</section>`;
}
function render(){
  appearance();
  if(!state.authenticated){casting.reset();software.reset();renderLogin();return;}
  const all=roles(),active=visibleAcceptedRoles(all,state.view?.hiddenRoleIds),archived=acceptedHiddenRoles(all,state.view?.hiddenRoleIds),debts=active.filter(isDebt),projects=groupProjects(active);
  const softwarePage=ui.page==='software';
  const pageHeading=softwarePage?'':`<h1>${ui.page==='casting'?'Кастинг':ui.page==='vacation'?'Отпуск':ui.page==='files'?'Мои файлы':ui.page==='projects'?'Твои проекты':ui.page==='studioProjects'?'Проекты студии':ui.page==='history'?'История ролей':'Мои долги'}</h1>`;
  const roleSearch=softwarePage?'':`<label class="actor-search">${icon('search')}<input id="search" placeholder="Найти роль или проект" value="${e(ui.query)}"></label>`;
  const focused=!softwarePage&&document.activeElement?.id==='search',caret=focused?document.activeElement.selectionStart:0;
  app.innerHTML=`<div class="actor-shell"><aside class="actor-sidebar"><div class="actor-brand"><img src="brand-mark.png" alt=""><span>Fundi Voice<small>Actor</small></span></div><nav><button class="nav-item ${ui.page==='projects'?'active':''}" data-page="projects">${icon('projects')}<span>Проекты</span><b>${projects.length}</b></button><button class="nav-item ${ui.page==='studioProjects'?'active':''}" data-page="studioProjects">${icon('studioProjects')}<span>Проекты студии</span></button><button class="nav-item ${ui.page==='debts'?'active':''} ${needsCorrection(debts)?'needs-attention':''}" data-page="debts">${icon('debts')}<span>Мои долги</span><b>${debts.length}</b></button><button class="nav-item ${ui.page==='history'?'active':''}" data-page="history">${icon('history')}<span>История</span><b>${archived.length}</b></button><button class="nav-item ${ui.page==='files'?'active':''}" data-action="recordings" aria-current="${ui.page==='files'?'page':'false'}">${icon('files')}<span>Мои файлы</span></button><button class="nav-item ${ui.page==='casting'?'active':''}" data-page="casting">${icon('casting')}<span>Кастинг</span></button><button class="nav-item ${ui.page==='software'?'active':''}" data-page="software">${icon('software')}<span>Студийное ПО</span></button></nav><div class="actor-profile"><div class="profile-initial">${e(state.username.slice(0,1).toUpperCase())}</div><div><strong>${e(state.username)}</strong><small>Актёр студии</small></div><button class="icon-btn" data-action="settings" aria-label="Настройки" title="Настройки">${icon('settings')}</button></div><button class="nav-item vacation-sidebar ${ui.page==='vacation'?'active':''}" data-page="vacation">${icon('vacation')}<span>Отпуск</span>${state.vacation?.current?.status==='active'?'<b>В отпуске</b>':''}</button></aside><main class="actor-main"><header class="actor-top"><div><span class="eyebrow">ЛИЧНОЕ ПРОСТРАНСТВО</span>${pageHeading}</div><div class="actor-tools"><button class="icon-btn notification-bell" data-action="messages" aria-label="Уведомления" title="Уведомления">${icon('bell')}<b data-message-count ${unread()||state.mailbox?.failed?.length?'':'hidden'}>${unread()||(state.mailbox?.failed?.length?'!':'')}</b></button>${roleSearch}<button class="btn ghost icon-text" data-action="sync" ${state.busy?'disabled':''}>${icon('sync')}${state.busy?'Обновляем…':'Обновить'}</button></div></header><div class="sync-line"><span class="sync-dot ${state.error?'offline':''}"></span><span>${state.error?'Нет свежего обновления':'Обновлено'} · ${e(stamp(state.lastSync))}</span></div>${state.error?`<div class="offline-note">${e(state.error)} Сохранённые назначения доступны для просмотра.</div>`:''}<div class="actor-content">${ui.page==='software'?'<div id="software-root"></div>':ui.page==='casting'?'<div id="casting-root"></div>':ui.page==='vacation'?vacationView():ui.page==='files'?actorFilesContent():ui.page==='projects'?renderProjects(active):ui.page==='studioProjects'?renderStudioCatalog():ui.page==='history'?renderHistory(archived):renderDebts(active)}</div><footer>Назначения обновляются раз в минуту, пока приложение работает. Закрытие окна оставляет приложение в трее.</footer></main></div>`;
  if(softwarePage)software.mount(document.querySelector('#software-root'));
  if(ui.page==='casting')casting.mount(document.querySelector('#casting-root'));
  if(focused){const input=document.querySelector('#search');input.focus();input.setSelectionRange(caret,caret);}
}
function renderRecovery(){
 const server=state.server||'https://fundi-voice-cloud.onrender.com';
 app.innerHTML=`<main class="auth-shell"><section class="auth-card"><div class="auth-brand"><img src="brand-mark.png" alt=""><div><strong>Fundi Voice</strong><span>Actor</span></div></div>
 <h1>Восстановление доступа</h1>
 <p class="auth-sub">Отправь запрос руководителю студии. После проверки он выдаст новый код приглашения. Все твои роли сохранятся.</p>
 <form id="recovery-form">
 <label>Сервер<input name="server" type="url" value="${e(server)}" required></label>
 <label>Логин, Telegram или имя актёра<input name="identifier" maxlength="128" required autocomplete="username" placeholder="Логин, @Telegram или имя"></label>
 <p class="form-error" id="recovery-error" role="alert"></p>
 <button class="btn primary auth-submit" type="submit">Отправить запрос</button>
 </form><div class="auth-footer"><button class="btn ghost" data-action="back-login" type="button">Назад ко входу</button></div>
 </section></main>`;
}
function renderLogin(){
  if(ui.recover){renderRecovery();return;}
  const server=state.server||'https://fundi-voice-cloud.onrender.com';
  app.innerHTML=`<main class="auth-shell"><section class="auth-card"><div class="auth-brand"><img src="brand-mark.png" alt=""><div><strong>Fundi Voice</strong><span>Actor</span></div></div><h1>${ui.activate?'Добро пожаловать в состав':'С возвращением'}</h1><p class="auth-sub">${ui.activate?'Вставь приглашение и создай свой аккаунт.':'Твои проекты, роли и сроки — в одном месте.'}</p><div class="auth-tabs"><button data-auth="login" class="${!ui.activate?'active':''}">Вход</button><button data-auth="activate" class="${ui.activate?'active':''}">По приглашению</button></div><form id="auth-form"><label>Сервер<input name="server" type="url" value="${e(server)}" required autocomplete="url"></label>${ui.activate?'<label>Приглашение<textarea name="code" rows="2" required placeholder="Код или всё сообщение от руководителя"></textarea></label>':''}<label>Логин<input name="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9_.-]{2,31}" autocomplete="username" placeholder="Твой ник латиницей"></label><label>Пароль<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="${ui.activate?'new-password':'current-password'}" placeholder="От 10 символов"></label>${ui.activate?'<label>Повтори пароль<input name="confirm" type="password" required minlength="10" maxlength="128" autocomplete="new-password"></label>':''}<p class="form-error" id="auth-error" role="alert">${e(state.error)}</p><button class="btn primary auth-submit" type="submit" ${formBusy?'disabled':''}>${formBusy?'Подключаемся…':ui.activate?'Создать аккаунт':'Войти'}</button></form><div class="auth-footer"><button type="button" class="btn ghost" data-action="recover">Забыли пароль?</button><span>Приглашение выдаёт руководитель студии.</span><button class="icon-btn" data-action="settings" title="Тема" aria-label="Тема">${icon('settings')}</button></div></section></main>`;
}
function empty(title,text){return `<div class="actor-empty"><div>${icon('projects')}</div><h2>${e(title)}</h2><p>${e(text)}</p></div>`;}
const telegramSourceLink=url=>typeof url==='string'&&/^https:\/\/(?:t\.me|telegram\.me)\/[A-Za-z0-9_+/-]+\/?$/.test(url);
function roleSortControl(){
  return `<label class="actor-role-sort-label" for="actor-role-sort"><span>${ui.page==='debts'?'Сортировка ролей':'Сортировка аниме по сумме реплик'}</span><select id="actor-role-sort" aria-label="${ui.page==='debts'?'Сортировка ролей':'Сортировка аниме по суммарному количеству реплик'}">${ACTOR_ROLE_SORTS.map(([id,label])=>`<option value="${id}" ${ui.roleSort===id?'selected':''}>${e(label)}</option>`).join('')}</select></label>`;
}
const ACTOR_ROLE_TIERS=[['main','Главные роли'],['supporting','Второстепенные роли'],['extras','Массовка']];
const actorRoleTier=role=>ACTOR_ROLE_TIERS.some(([key])=>key===role?.roleTier)?role.roleTier:'supporting';
const actorRoleTierLabel=role=>actorRoleTier(role)==='main'?'Главная роль':actorRoleTier(role)==='extras'?'Массовка':'Второстепенная';
function renderTieredActorRoles(items,renderRole){
  return ACTOR_ROLE_TIERS.map(([key,title])=>{
    const roles=items.filter(role=>actorRoleTier(role)===key);
    return roles.length?`<div class="actor-tier-header actor-tier-${key}"><strong>${title}</strong><small>${roles.length} рол.</small></div>`+roles.map(renderRole).join(''):'';
  }).join('');
}
function renderProjects(all){
  const projects=sortActorProjects(groupProjects(all,ui.query),ui.roleSort);
  if(!projects.length)return empty(ui.query?'Ничего не найдено':'Нет ролей в проектах',ui.query?'Попробуй другой запрос.':'Принятые роли могут находиться во вкладке «История».');
  const sections=PROJECT_PRIORITIES.map(([key,title])=>{
    const group=projects.filter(p=>{
      const priority=p.roles[0]?.projectPriority;
      return (priority==='high'||priority==='low'?priority:'normal')===key;
    });
    if(!group.length)return '';
    return `<details class="project-priority-section" data-project-priority="${key}" ${collapsedPrioritySections.has(key)?'':'open'}>
      <summary class="project-priority-heading"><span class="project-priority-mark" aria-hidden="true"></span><strong>${title}</strong><span class="project-priority-count">${group.length}</span><span class="project-priority-chevron" aria-hidden="true"></span></summary>
      <div class="project-stack">${group.map(p=>renderActorProject(p,projects.length)).join('')}</div></details>`;
  }).join('');
  return `<div class="actor-role-sort-bar">${roleSortControl()}</div><div class="project-priority-sections">${sections}</div>`;
}
function renderActorProject(p,projectCount){
    const debt=p.roles.filter(isDebt).length,done=p.roles.filter(r=>r.status==='done').length;
    const sources=[...new Set(p.roles.map(r=>r.sourceUrl).filter(telegramSourceLink))];
    const projectSource=sources.length===1?sources[0]:'';
    const title=projectSource?`<a class="project-source-link" href="${e(projectSource)}" target="_blank" rel="noopener noreferrer" title="Открыть исходники в Telegram">${e(p.title)} ↗</a>`:`${e(p.title)}`;

    return `<details class="actor-project" data-project="${e(p.id)}" ${ui.expanded.has(p.id)||(projectCount<4&&!ui.collapsed.has(p.id))?'open':''}><summary><span class="project-monogram">${e(p.title.slice(0,1))}</span><span class="project-heading"><strong>${title}</strong><small>${p.season?'Сезон '+e(p.season)+' · ':''}${p.episodes.size} сер. · ${p.roles.length} рол. · ${actorProjectWorkload(p).known?`Σ ${actorProjectWorkload(p).total} репл.${actorProjectWorkload(p).missing?' (частично)':''}`:'Реплики не указаны'}</small></span><span class="project-meta">${ageBadge(p.roles[0]?.projectCreatedAt,true)}${debt?`<span class="debt-count">${debt} к записи</span>`:`<span class="all-done">${done===p.roles.length?'Всё принято':'В работе'}</span>`}</span>${icon('chevron')}</summary><div class="project-episodes">${[...p.episodes.values()].sort((a,b)=>Number(a.number)-Number(b.number)).map(ep=>`<section class="actor-episode"><h3>${ep.number?'Серия '+e(ep.number):e(ep.title||'Серия')}${ep.title&&ep.number?` <span>· ${e(ep.title)}</span>`:''}${[...new Set(ep.roles.map(r=>r.sourceUrl).filter(telegramSourceLink))][0]?` <a class="episode-source-link" href="${e([...new Set(ep.roles.map(r=>r.sourceUrl).filter(telegramSourceLink))][0])}" target="_blank" rel="noopener noreferrer">Исходники ↗</a>`:''}</h3><div class="role-list">${renderTieredActorRoles(sortActorRoles(ep.roles,ui.roleSort),r=>roleRow(r,false))}</div></section>`).join('')}</div></details>`;
}
function renderHistory(hiddenRoles){
  const filtered=hiddenRoles.filter(r=>matches(r,ui.query));
  if(!filtered.length)return empty(ui.query?'В истории ничего не найдено':'История пока пуста',
    ui.query?'Попробуй другой запрос.':'Здесь будут находиться принятые роли, скрытые тобой или руководителем.');
  const projects=groupProjects(filtered);
  return `<section class="actor-history-intro"><div>${icon('history')}<strong>Завершённые роли</strong></div><p>Эти роли скрыты из активных проектов, но сохранены в студии. Ты или руководитель можете вернуть любую роль обратно.</p></section>
    <div class="actor-history-stack">${[...projects.values()].map(p=>`<section class="actor-history-project">
      <h2>${e(p.title)}${p.season?' · Сезон '+e(p.season):''}</h2>
      ${[...p.episodes.values()].sort((a,b)=>Number(a.number||0)-Number(b.number||0)).map(ep=>`<div class="actor-history-episode">
      <h3>${ep.number?'Серия '+e(ep.number):e(ep.title||'Серия')}${ep.title&&ep.number?' · '+e(ep.title):''}</h3>
      <div class="actor-history-role-list">${renderTieredActorRoles(ep.roles,r=>roleRow(r,true,true))}</div>
      </div>`).join('')}
    </section>`).join('')}</div>`;
}
function roleImageThumb(role) {
  const src=role?.image;
  if(typeof src!=='string'||src.length>150000||!/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/i.test(src))return '';
  return `<button type="button" class="role-character-image" data-role-image-open aria-label="Увеличить персонажа ${e(role.character)}"><img src="${e(src)}" alt="${e(role.character)}"></button>`;
}
function roleRow(role,showProject=true,hidden=false){
  const late=role.due&&role.due<today()&&isDebt(role);
  const review=role.review;
  const feedback=review?.messageText&&(review.messageKind==='note'||review.messageKind===review.state)?review.messageText:'';
  return `<div class="actor-role-wrap"><div class="actor-role" data-status="${e(role.status)}">
    <div class="role-name">${roleImageThumb(role)}<strong>${e(role.character)}</strong><span class="actor-tier-label actor-tier-${actorRoleTier(role)}">${e(actorRoleTierLabel(role))}</span>${Number.isInteger(role.lineCount)&&role.lineCount>=0?`<small class="actor-role-lines ${actorWorkloadClass(role.lineCount)}" title="${role.lineCount<=50?'Мало реплик (0–50)':role.lineCount<=100?'Средний объём (51–100)':'Много реплик (101+)'}">Реплик: ${role.lineCount}</small>`:''}${showProject?`<small>${e(role.projectTitle)} · ${role.season?'С'+e(role.season)+' · ':''}${role.episodeNumber?'Серия '+e(role.episodeNumber):e(role.episodeTitle||'Серия')}</small>`:''}</div>
    <div class="actor-role-progress"><span class="role-stage stage-${e(role.status)}">${e(role.reviewLabel)}</span>${['waiting','retake','pickup','recording'].includes(role.status)?`<label class="actor-recording-check" title="Отметить начало записи"><input type="checkbox" class="recording-toggle" data-role="${e(role.roleId)}" ${role.status==='recording'?'checked':''}> В записи</label>`:''}${ageBadge(role.createdAt)}</div>
    <span class="role-due ${late?'overdue':''}">${late?'Просрочено · ':''}${e(dueLabel(role.due))}</span>
    <div class="actor-role-submission">${roleSubmissionActions(role,hidden)}</div>
  </div>${feedback?`<div class="role-feedback" data-kind="${e(review.messageKind)}"><strong>${e(messageKind(review.messageKind))}</strong><p>${e(feedback)}</p></div>`:''}</div>`;
}
function roleSubmissionActions(role,hidden){
  const id=e(role.roleId);
  if(role.status==='done')
    return `<button class="btn ghost actor-role-visibility" data-action="role-visibility" data-role="${id}" data-hidden="${hidden?'false':'true'}">${hidden?'Вернуть в мои роли':'Скрыть из кабинета'}</button>`;
  const transfer=state.transfer;
  const busy=transfer?.state==='running';
  const enabled=state.view?.submissionActionsAvailable===true;
  if(busy&&(transfer.roleIds||[transfer.roleId]).includes(role.roleId))
    return transfer.canCancel?'<button class="btn ghost danger" data-action="actor-transfer-cancel">Отменить загрузку</button>':`<span class="muted">${e(transfer.phase)}</span>`;
  if(role.queued)return '';
  if(enabled&&role.review?.state==='pending'&&role.review.submissionId>0)
    return `<button class="btn ghost danger" data-action="cancel-submission" data-role="${id}" ${busy?'disabled':''}>Отменить сдачу</button>`;
  const disabled=enabled&&!busy?'':'disabled';
  const multiple=state.view?.recordingBatchesAvailable===true;
  const shared=multiple&&sharedRecordingRoles(role).length>1;
  return `<button class="btn ghost" data-action="submit-without-upload" data-role="${id}" ${disabled}>Сдать без загрузки</button>
    <button class="btn primary" data-action="upload-recording" data-role="${id}" ${disabled}>${multiple?'Загрузить файлы':'Загрузить файл'}</button>
    ${shared?`<button class="btn ghost" data-action="shared-recording" data-role="${id}" ${disabled}>Один файл на несколько ролей</button>`:''}`;
}
function sharedRecordingRoles(role){
  return roles().filter(item=>item.projectId===role.projectId&&item.episodeId===role.episodeId&&
    !item.queued&&item.status!=='done'&&item.review?.state!=='pending');
}
function showSharedRecording(roleId){
  const role=roles().find(item=>item.roleId===roleId);
  if(!role||modal.open||state.transfer?.state==='running'||state.view?.recordingBatchesAvailable!==true)return;
  const targets=sharedRecordingRoles(role);
  if(targets.length<2)return;
  modal.dataset.view='shared-recording';
  modal.innerHTML=`<div class="modal-head">
    <div><h2 id="modal-title">Один файл на несколько ролей</h2>
    <span class="muted">${e(role.projectTitle)} · Серия ${e(role.episodeNumber||'—')}</span></div>
    </div><label class="shared-select-all"><input type="checkbox" data-shared-select-all checked> Выбрать все роли серии</label>
    <div class="shared-role-list">${targets.map(item=>`<label><input type="checkbox" name="shared-role" value="${e(item.roleId)}" checked> ${e(item.character)}</label>`).join('')}</div>
    <div class="actor-confirm-actions">
      <button type="button" class="btn ghost" data-action="close-modal" autofocus>Отмена</button>
      <button type="button" class="btn primary" data-action="upload-shared-recording" data-role="${e(roleId)}">Выбрать файл</button>
    </div>`;
  modal.showModal();
}
modal.addEventListener('change',event=>{
  if(modal.dataset.view!=='shared-recording')return;
  const options=[...modal.querySelectorAll('input[name=shared-role]')];
  const all=modal.querySelector('[data-shared-select-all]');
  if(event.target===all)options.forEach(option=>{option.checked=all.checked;});
  const chosen=options.filter(option=>option.checked).length;
  all.checked=chosen===options.length;
  all.indeterminate=chosen>0&&chosen<options.length;
  modal.querySelector('[data-action="upload-shared-recording"]').disabled=chosen<2;
});
async function chooseRecordings(roleId,roleIds=[roleId]){
  if(!state.authenticated||state.transfer?.state==='running')return;
  const multiple=roleIds.length===1&&state.view?.recordingBatchesAvailable===true;
  const selected=await openFileBrowser(api,{mode:'file',multiple,title:multiple?'Выбери записи для отправки':'Выбери запись для отправки'});
  if(!selected)return;
  const paths=selected.paths||(selected.path?[selected.path]:[]);
  const result=await api('files/upload',{roleId,roleIds,multiple,paths});
  if(!result.cancelled){state=result;render();renderTransferNotice();}
}
function confirmSubmissionWithoutUpload(roleId){
  const role=roles().find(item=>item.roleId===roleId);
  if(!role||role.queued||role.status==='done'||role.review?.state==='pending'&&role.review.submissionId>0||modal.open)return;
  modal.dataset.view='submit-without-upload';
  modal.innerHTML=`<div class="modal-head">
    <div><h2 id="modal-title">Сдать роль без загрузки?</h2><span class="muted">${e(role.character)} · ${e(role.projectTitle)}</span></div>
  </div><div class="actor-confirm-actions">
    <button type="button" class="btn ghost" data-action="close-modal" autofocus>Нет</button>
    <button type="button" class="btn primary" data-action="confirm-submit-without-upload" data-role="${e(role.roleId)}">Да</button>
  </div>`;
  modal.showModal();
}
document.addEventListener('change',async event=>{
  const input=event.target.closest?.('.recording-toggle');
  if(!input)return;
  const desired=input.checked;input.disabled=true;
  try{
    state=await api('recording',{roleId:input.dataset.role,recording:desired});
    render();
    toast(desired?'Отмечено: запись начата.':'Отметка записи снята.');
  }catch(err){input.checked=!desired;input.disabled=false;toast(err.message||'Не удалось обновить статус',true);}
});
async function showActorFiles(){
  state=await api('files/refresh',{});
  ui.page='files';ui.query='';modal.close();render();
  renderTransferNotice();
}
function actorFilesContent(){
  const items=(state.files||[]).filter(f=>!ui.query||f.fileName.toLocaleLowerCase('ru').includes(ui.query.toLocaleLowerCase('ru')));
  const busy=state.transfer?.state==='running';
  return `${storageMeter(state.usedBytes,state.quotaBytes)}<div class="file-toolbar"><button class="btn ghost" data-action="refresh-recordings">Обновить список</button></div>${state.fileError?`<p class="file-error">${e(state.fileError)}</p>`:''}<div class="recording-list">${items.map(f=>{
    const role=roles().find(r=>r.roleId===f.roleId);
    const linked=f.roles||[];
    const context=linked.length>1?'Общий файл · '+linked.map(item=>item.character).join(' · '):
      (role?role.character+' · '+role.projectTitle:linked[0]?.character||'Роль больше не назначена тебе');
    return `<article class="recording-entry"><strong>${e(f.fileName)}</strong><div class="recording-context">${e(context)}</div><div class="recording-meta"><span>${e(formatBytes(f.size))}</span><span>${e(stamp(f.createdAt))}</span><span>${e(fileStatus(f.status))}</span></div><div class="recording-actions">${role&&role.status!=='done'&&role.review?.state!=='pending'&&!f.submitted&&f.status!=='deleting'?`<button class="btn ghost" data-action="confirm-recording" data-file="${e(f.fileId)}" ${busy||role.queued?'disabled':''}>${f.status==='ready'?'Сдать загруженное':'Проверить загрузку'}</button>`:''}${linked.length>1?'':`<button class="btn ghost danger" data-action="delete-recording" data-file="${e(f.fileId)}" ${busy?'disabled':''}>${f.status==='deleting'?'Повторить удаление':'Удалить из облака'}</button>`}</div></article>`;
  }).join('')||'<div class="recording-empty">Файлов пока нет. Их можно добавить в карточке роли.</div>'}</div><p class="file-hint">Во время передачи сначала нажми «Отменить передачу».</p>`;
}
function showMessages(){
  const scroll=modal.querySelector('.notification-list')?.scrollTop||0;
  modal.dataset.view='messages';
  const messages=[...(state.mailbox?.messages||[])].sort((a,b)=>b.id-a.id),failed=state.mailbox?.failed||[];
  const messagesToolbar=messages.length?`<div class="notification-toolbar"><span class="muted">История сообщений</span><button class="btn ghost delete-all" data-action="delete-all-messages">Удалить все</button></div>`:'';
  modal.innerHTML=`<div class="modal-head"><div><h2 id="modal-title">Уведомления</h2><span class="muted">${unread()?unread()+' непрочитанных':'Все прочитаны'}</span></div><button class="icon-btn" data-action="close-modal" aria-label="Закрыть">${icon('close')}</button></div>${messagesToolbar}${failed.length?`<p class="form-error">Не отправлено: ${e(failed.at(-1).error)} Можно повторить сдачу из списка ролей.</p><button class="btn ghost" data-action="dismiss-failed">Убрать ошибки</button>`:''}<div class="notification-list">${messages.slice(0,notificationLimit).map(item=>`<article class="notification-item ${item.read?'':'unread'}" data-kind="${e(item.kind||'')}"><div class="notification-item-head"><strong>${e(messageKind(item.kind))}</strong><time>${e(stamp(item.createdAt))}</time></div>${item.kind==='software_update'?'':`<div class="notification-role">${e(item.role?.character||'Неизвестная роль')} · ${e(item.role?.projectTitle||'Проект')} · ${item.role?.episodeNumber?'Серия '+e(item.role.episodeNumber):'Серия'}</div>`}${item.text&&item.text!==messageKind(item.kind)?`<p>${e(item.text)}</p>`:''}<div class="notification-actions">${item.kind==='software_update'?`<button class="btn ghost" data-action="message-software" data-id="${e(item.role?.roleId?.slice(9)||'')}">К программе</button>`:''}${item.role?.roleId&&hasAssignedRole(roles(),item.role?.roleId)?`<button class="btn ghost" data-action="message-role" data-message="${item.id}" data-role="${e(item.role.roleId)}">Открыть роль</button>`:''}<button class="btn ghost delete-message" data-action="delete-message" data-message="${item.id}">Удалить</button>${!item.read?`<button class="btn ghost" data-action="read-message" data-message="${item.id}">Прочитано</button>`:''}</div></article>`).join('')||'<p class="muted">Назначения ролей, решения руководителя и изменения статусов появятся здесь.</p>'}</div>${messages.length>notificationLimit?'<button class="btn ghost" data-action="more-messages">Показать ещё</button>':''}`;
  if(!modal.open)modal.showModal();modal.querySelector('.notification-list').scrollTop=scroll;
}
function updateMessageBadge(){const node=document.querySelector('[data-message-count]');if(node){const failed=state.mailbox?.failed?.length||0;node.textContent=unread()||(failed?'!':'');node.hidden=!unread()&&!failed;}}
function renderDebts(all){
  const selected=sortActorRoles(selectDebts(all,{query:ui.query,filter:ui.filter}),ui.roleSort);
  const filters=[['all','Все'],['waiting','Жду запись'],['retake','На перезапись'],['pickup','Дописать'],['late','Просрочено']];
  return `<div class="debt-filters">${filters.map(([id,name])=>`<button data-filter="${id}" class="${ui.filter===id?'active':''}">${name}</button>`).join('')}<span>${selected.length} рол.</span></div><div class="actor-role-sort-bar">${roleSortControl()}</div>${selected.length?`<div class="role-list debts-list">${renderTieredActorRoles(selected,r=>roleRow(r))}</div>`:empty('Долгов нет',ui.query||ui.filter!=='all'?'По выбранному фильтру ничего нет.':'Все ожидающие запись, перезапись и недостающие реплики появятся здесь.')}`;
}
function settings(){
  modal.dataset.view='settings';
  modal.innerHTML=`<div class="modal-head"><div><h2 id="modal-title">Настройки</h2><span class="muted">Личные настройки этого компьютера</span></div><button class="icon-btn" data-action="close-modal" aria-label="Закрыть">${icon('close')}</button></div><p class="small muted">Статичные и анимированные темы. Выбор сохраняется на этом компьютере.</p><h3 class="theme-section-heading">Обычные темы</h3><div class="theme-grid">${THEMES.filter(([id])=>!id.startsWith('living-')).map(([id,name])=>`<button data-theme="${id}" class="actor-theme ${ui.theme===id?'selected':''}"><span class="theme-preview ${id}"></span><strong>${e(name)}</strong></button>`).join('')}</div><h3 class="theme-section-heading">Анимированные градиенты</h3><div class="theme-grid">${THEMES.filter(([id])=>id.startsWith('living-')).map(([id,name])=>`<button data-theme="${id}" class="actor-theme ${ui.theme===id?'selected':''}"><span class="theme-preview ${id}"></span><strong>${e(name)}</strong></button>`).join('')}</div><label class="motion-option"><input id="motion" type="checkbox" ${ui.motion?'checked':''}> Анимации</label>${state.authenticated?`<div class="account-settings"><span>${e(state.username)}</span><button class="btn ghost" data-action="logout">${icon('logout')}Выйти из аккаунта</button></div>`:''}<p class="small muted">Приложение остаётся в трее после закрытия окна. Для полного выхода нажми правой кнопкой значок Fundi Voice Actor → «Выход».</p><button class="btn ghost" data-action="exit-app">Завершить приложение</button>`;
  modal.showModal();
}
async function update(manual=false){
  const next=manual?await api('sync',{}):await api('status');
  const lostAccess=state.authenticated&&!next.authenticated;
  const changed=JSON.stringify(next)!==lastStatus;state=next;lastStatus=JSON.stringify(next);
  if(lostAccess){studioCatalog=null;studioCatalogError='';modal.close();ui.query='';ui.expanded.clear();ui.collapsed.clear();render();return;}
  updateMessageBadge();renderTransferNotice();
  if(changed&&modal.open&&modal.dataset.view==='messages')showMessages();
  if(changed&&(state.authenticated||!document.querySelector('#auth-form input:focus'))&&!modal.open)render();
  if(state.authenticated&&ui.page==='studioProjects'&&(manual||Date.now()-studioCatalogCheckedAt>=60000))await loadStudioCatalog();
  if(state.authenticated&&ui.page==='software')void software.refresh({quiet:!manual});
}
document.addEventListener('click',async event=>{
  const priorityHeading=event.target.closest('summary.project-priority-heading');
  if(priorityHeading){
    event.preventDefault();
    const section=priorityHeading.parentElement,key=section.dataset.projectPriority;
    section.open=!section.open;
    if(section.open)collapsedPrioritySections.delete(key);else collapsedPrioritySections.add(key);
    saveAppearance();return;
  }
  const button=event.target.closest('button');if(!button)return;
  try{
    if(button.dataset.page){ui.page=button.dataset.page;ui.query='';render();if(ui.page==='studioProjects')await loadStudioCatalog();}
    if(button.dataset.auth){ui.activate=button.dataset.auth==='activate';render();}
    if(button.dataset.action==='recover'){ui.recover=true;render();return;}
    if(button.dataset.action==='back-login'){ui.recover=false;render();return;}
    if(button.dataset.filter){ui.filter=button.dataset.filter;render();}
    if(button.dataset.theme){ui.theme=button.dataset.theme;appearance();saveAppearance();modal.querySelectorAll('[data-theme]').forEach(b=>b.classList.toggle('selected',b.dataset.theme===ui.theme));}
    const action=button.dataset.action;
    if(action==='settings')settings();
    if(action==='vacation-end'){
      if(!window.confirm(state.vacation?.current?.status==='planned'?'Отменить запланированный отпуск?':'Закончить отпуск и вернуться к работе?'))return;
      button.disabled=true;state=await api('vacation/end',{});render();toast('Статус отпуска обновлён.');
    }
    if(action==='exit-app'){await api('exit',{});modal.close();app.innerHTML=empty('Actor закрыт','Для запуска открой Fundi Voice Actor с ярлыка.');document.querySelector('#file-transfer-slot').innerHTML='';return;}
    if(action==='close-modal'){modal.close();modal.dataset.view='';render();}
    if(action==='messages')showMessages();
    if(action==='more-messages'){notificationLimit+=50;showMessages();}
    if(action==='dismiss-failed'){state=await api('messages/dismiss-failed',{});showMessages();updateMessageBadge();}
    
    if(action==='role-visibility'){
      button.disabled=true;
      const hidden=button.dataset.hidden==='true';
      state=await api('roles/visibility',{roleId:button.dataset.role,hidden});
      render();toast(hidden?'Роль перемещена во вкладку «История».':'Роль возвращена в «Проекты».');
    }
    if(action==='recordings')await showActorFiles();
    if(action==='refresh-recordings'){state=await api('files/refresh',{});render();}
    if(action==='upload-recording'){
      button.disabled=true;
      try{await chooseRecordings(button.dataset.role);}
      finally{if(button.isConnected)button.disabled=false;}
    }
    if(action==='shared-recording')showSharedRecording(button.dataset.role);
    if(action==='upload-shared-recording'){
      if(modal.dataset.view!=='shared-recording')return;
      const roleIds=[...modal.querySelectorAll('input[name=shared-role]:checked')].map(input=>input.value);
      if(roleIds.length<2)return;
      const roleId=roleIds.includes(button.dataset.role)?button.dataset.role:roleIds[0];
      modal.close();
      await chooseRecordings(roleId,roleIds);
    }
    if(action==='confirm-recording'){
      button.disabled=true;state=await api('files/confirm',{fileId:button.dataset.file});render();toast('Запись подтверждена. Роль сдана.');
    }
    if(action==='delete-recording'){
      const file=(state.files||[]).find(f=>f.fileId===button.dataset.file);
      if(file&&window.confirm('Удалить «'+file.fileName+'» из облака? Восстановить файл будет нельзя.')){
        button.disabled=true;state=await api('files/delete',{fileId:file.fileId});render();renderTransferNotice();toast('Файл удалён. Место в облаке освобождено.');
      }
    }
    if(action==='actor-transfer-cancel'){state=await api('transfer/cancel',{});render();renderTransferNotice();}
    if(action==='actor-transfer-hide'){hiddenTransferId=state.transfer?.id||'';renderTransferNotice();}
    if(action==='submit-without-upload')confirmSubmissionWithoutUpload(button.dataset.role);
    if(action==='confirm-submit-without-upload'){
      if(!modal.open||modal.dataset.view!=='submit-without-upload'||!modal.contains(button))return;
      button.disabled=true;
      state=await api('submit',{roleId:button.dataset.role,withoutUpload:true});
      if(modal.open&&modal.contains(button))modal.close();
      else if(!modal.open)render();
      toast('Сдача без загрузки отправляется руководителю.');
    }
    if(action==='cancel-submission'){
      const role=roles().find(item=>item.roleId===button.dataset.role);
      const review=role?.review;
      if(review?.state!=='pending'||!review.submissionId)return;
      const consequence=review.sharedFile?'Общий файл останется у остальных персонажей.':
        review.fileCount>1?`Файлов этой сдачи будет удалено из облака: ${review.fileCount}.`:
        `Файл «${review.fileName}» будет удалён из облака.`;
      if(review.fileId&&!window.confirm('Отменить сдачу? '+consequence))return;
      button.disabled=true;
      try{
        state=await api('submissions/cancel',{roleId:role.roleId,submissionId:review.submissionId,fileId:review.fileId||null});
        render();toast('Сдача отменена.');
      }catch(error){await update();throw error;}
    }
    if(action==='read-message'){state=await api('messages/read',{id:Number(button.dataset.message)});showMessages();updateMessageBadge();}
    if(action==='delete-message'){button.disabled=true;state=await api('messages/delete',{ids:[Number(button.dataset.message)]});showMessages();updateMessageBadge();toast('Уведомление удалено.');}
    if(action==='delete-all-messages'&&window.confirm('Удалить все уведомления? Это действие не удаляет роли и записи.')){button.disabled=true;state=await api('messages/delete',{all:true});notificationLimit=50;showMessages();updateMessageBadge();toast('История уведомлений очищена.');}
    if(action==='message-software'){
      modal.close();
      ui.page='software';ui.query='';render();software.open(button.dataset.id);
    }
    if(action==='message-role'){
      state=await api('messages/read',{id:Number(button.dataset.message)});
      const role=roles().find(item=>item.roleId===button.dataset.role);modal.close();
      if(role){ui.page=(state.view?.hiddenRoleIds||[]).includes(role.roleId)?'history':'projects';ui.query=role.character;ui.expanded.add(role.projectId);ui.collapsed.delete(role.projectId);render();}
      else{render();toast('Эта роль больше не назначена тебе.');}
    }
    if(action==='sync'){button.disabled=true;await update(true);toast(state.error||studioCatalogError||'Роли обновлены',!!(state.error||studioCatalogError));}
    if(action==='logout'){
      hiddenTransferId='';studioCatalog=null;studioCatalogError='';state=await api('logout',{});ui.query='';ui.page='projects';ui.expanded.clear();ui.collapsed.clear();modal.close();render();renderTransferNotice();toast('Выход выполнен. Сохранённые роли удалены с этого компьютера.');
    }
  }catch(error){toast(error.message,true);}
  finally{if(button.isConnected)button.disabled=false;}
});
function saveAppearance(){try{localStorage.setItem('fundi-actor-appearance',JSON.stringify({theme:ui.theme,motion:ui.motion,roleSort:ui.roleSort,collapsedPrioritySections:[...collapsedPrioritySections]}));}catch{}}
document.addEventListener('input',event=>{if(event.target.id==='search'){ui.query=event.target.value;render();}});
document.addEventListener('toggle',event=>{
  const element=event.target;if(!element.matches?.('details.actor-project'))return;
  const id=element.dataset.project;if(element.open){ui.expanded.add(id);ui.collapsed.delete(id);}else{ui.collapsed.add(id);ui.expanded.delete(id);}
},true);
document.addEventListener('change',event=>{if(event.target.id==='motion'){ui.motion=event.target.checked;appearance();saveAppearance();}if(event.target.id==='actor-role-sort'){ui.roleSort=ACTOR_ROLE_SORTS.some(([id])=>id===event.target.value)?event.target.value:'default';saveAppearance();render();}});
document.addEventListener('change',event=>{
  const checkbox=event.target.closest?.('input[data-vacation-indefinite]');if(!checkbox)return;
  const input=checkbox.closest('form')?.querySelector('input[name=endDate]');if(!input)return;
  input.disabled=checkbox.checked;input.required=!checkbox.checked;
});
document.addEventListener('submit',async event=>{
  if(event.target.id==='recovery-form'){
    event.preventDefault();const form=event.target,button=form.querySelector('[type=submit]');
    const data=Object.fromEntries(new FormData(form));
    button.disabled=true;
    try {
      const receipt=await api('recovery/request',data);
      ui.recover=false;render();toast(receipt.message||'Запрос отправлен руководителю студии.');
    } catch(error){const target=document.querySelector('#recovery-error');if(target)target.textContent=error.message;}
    finally{if(button.isConnected)button.disabled=false;}
    return;
  }
  if(event.target.id==='vacation-create-form'||event.target.id==='vacation-update-form'){
    event.preventDefault();const form=event.target,button=form.querySelector('[type=submit]');
    const values=new FormData(form),reason=String(values.get('reason')||''),indefinite=values.has('indefinite'),endDate=indefinite?null:(String(values.get('endDate')||'')||null);
    if(!indefinite&&!endDate){toast('Укажи дату возвращения или отметь «Бессрочно».',true);return;}
    button.disabled=true;
    try{
      if(form.id==='vacation-create-form'){
        const startDate=String(values.get('startDate')||'');
        const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
        state=await api('vacation/start',{startDate,endDate,reason,timeZone});
      }else state=await api('vacation/update',{endDate,reason});
      render();toast('Отпуск сохранён и синхронизирован с сервером.');
    }catch(problem){toast(problem.message,true);}
    finally{if(button.isConnected)button.disabled=false;}
    return;
  }
  if(event.target.id!=='auth-form')return;event.preventDefault();
  if(formBusy)return;const form=event.target,data=Object.fromEntries(new FormData(form)),button=form.querySelector('[type=submit]');
  if(ui.activate&&data.password!==data.confirm){document.querySelector('#auth-error').textContent='Пароли не совпадают.';return;}
  formBusy=true;button.disabled=true;button.textContent='Подключаемся…';document.querySelector('#auth-error').textContent='';
  try{delete data.confirm;state=await api(ui.activate?'activate':'login',data);data.password='';if(!state.authenticated)throw new Error(state.error||'Вход не выполнен.');ui.activate=false;render();}
  catch(error){const target=document.querySelector('#auth-error');if(target)target.textContent=error.message;}
  finally{formBusy=false;if(button.isConnected){button.disabled=false;button.textContent=ui.activate?'Создать аккаунт':'Войти';}}
});
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.code==='KeyK'){event.preventDefault();document.querySelector('#search, #software-root input[type="search"]')?.focus();}});
modal.addEventListener('click',event=>{if(event.target===modal){const r=modal.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)modal.close();}});
modal.addEventListener('close',()=>{modal.dataset.view='';render();});
async function boot(){
  appearance();
  const params=new URLSearchParams(location.hash.slice(1));token=params.get('key')||sessionStorage.getItem('fundi-actor-key')||'';
  if(location.hostname!=='127.0.0.1'||!token){app.innerHTML=empty('Открой приложение','Запусти Fundi Voice Actor с ярлыка или через FundiVoiceActor.exe.');return;}
  sessionStorage.setItem('fundi-actor-key',token);history.replaceState(null,'',location.pathname);
  try{await update();startUpdateNotice({api,label:'Actor',beforeRestart:async()=>{
        if(casting.busy){toast('Дождись окончания загрузки пробы или останови её перед обновлением.',true);return false;}
    if(state.transfer?.state==='running'){toast('Дождись окончания загрузки записи перед обновлением.',true);return false;}
    return true;
  }});setInterval(()=>update().catch(()=>{}),1500);}catch(error){app.innerHTML=empty('Не удалось открыть Actor',error.message);}
}
function castingDownload(result){
 if(!/^\/v1\/studio\/files\/content\?/.test(result.downloadPath||''))throw Error('Неверная ссылка на пробу.');
 const a=document.createElement('a');a.href=cloudFileUrl(result.downloadPath,result,state.server);a.download=result.fileName||'';a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove();
}

async function castingUploadPart(fileId,number,part,signal,onProgress){
 const response=await fetch('/api/casting/parts/'+fileId+'/'+number,{method:'PUT',headers:{'X-Fundi-Key':token,'Content-Type':'application/octet-stream'},body:part,signal});
 const result=await response.json();if(!response.ok)throw Error(result.message||result.error||'Не удалось загрузить часть пробы.');onProgress(part.size);
}
const software=createSoftwareLibrary({
  identity:()=>state.server+'|'+state.username+'|'+state.authenticated,
  load:()=>api('software'),
  resolveUrl:async id=>{
    const result=await api('software/download',{id});
    return cloudFileUrl(contentPath(result),result,state.server);
  }
});
const casting=createCasting({identity:()=>state.server+'|'+state.username+'|'+state.authenticated,
 request:(action,data)=>api('casting',{action,data:data||{}}),uploadPart:castingUploadPart,download:castingDownload});
boot();
