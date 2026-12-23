import { language } from './i18n'

// Translate protocol and validation messages only at the presentation boundary.
// Keep diagnostics and serialized projects independent of the viewer's language.
const chinese: Record<string, string> = {
  'Cannot align without breaking a connection': '无法在保留现有连接的情况下对齐',
  'Stud out of reach': '接点太远',
  'No connection here': '此处没有连接',
  'Beyond cable length': '超过线长',
  'Invalid physical board finish': '底板材质或颜色无效',
  'Invalid physical part': '元件无效',
  'Place loose accessories on the board': '请将独立配件放在拼装板上',
  'Align all terminals with board posts': '请将所有接线端与底板上的接点对齐',
  'Support every terminal at the same height': '每个接线端下方都要有相同高度的支撑',
  'This space is occupied': '此处已有元件',
  'Leave room for the moving parts to turn': '请为活动元件留出转动空间',
  'Wait for pending changes to finish.': '请等待当前修改保存完毕。',
  'Waiting for pending edits. Try again in a moment.': '正在保存修改，请稍后重试。',
  'Could not save a recovery copy.': '无法保存恢复副本。',
  'A device save failed.': '保存到本机失败。',
  'Return Home to open the link.': '请返回首页再打开链接。',
  'Remix saved on this device.': '改编版本已保存到本机。',
  'Design changed. Refresh your library first.': '设计已更改，请先刷新设计库。',
  'A copy already exists at this destination.': '目标位置已有副本。',
  'Invalid cloud record': '云端记录无效',
  'Invalid cloud design. Local copy preserved.': '云端设计无效，已保留本机副本。',
  'New cloud edits arrived. Refresh to reconcile.': '云端有新的修改，请刷新后合并。',
  'Could not sync changes.': '无法同步修改。',
  'Could not save the joined design.': '无法保存加入的设计。',
  'Could not save changes. Export a backup before leaving.': '无法保存修改。请在离开前导出备份。',
  'Changed in another tab. Saved a separate copy.': '其他标签页已修改此设计，已另存为副本。',
  'Saved on this device. Open Home to retry cloud sync.': '已保存到本机。返回首页可重试云端同步。',
  'Could not save changes. Export a backup.': '无法保存修改，请导出备份。',
  'Enter a commit message of up to 256 characters.': '请填写提交说明，最多 256 个字符。',
  'Branch not found.': '找不到分支。',
  'Commit not found.': '找不到提交。',
  'This world belongs to a different project.': '此电路属于其他项目。',
  'Enter a branch name of up to 64 characters.': '请填写分支名称，最多 64 个字符。',
  'That branch already exists.': '该分支已存在。',
  'Switch to another branch before deleting this one.': '请先切换到其他分支，再删除此分支。',
  'Commit this branch’s changes before deleting it.': '删除前请先提交此分支的修改。',
  'Merge this branch into the active branch first.': '请先将此分支合并到当前分支。',
  'There are no changes to commit.': '没有可提交的修改。',
  'The layout contains overlapping or unsupported parts.': '布局中有元件重叠或缺少支撑。',
  'Overlapping schematic components.': '原理图中的元件重叠。',
  'Resolve each conflict before merging.': '请先解决所有冲突，再合并。',
  'Commit your changes before merging.': '请先提交修改，再合并。',
  'Switch to the incoming branch and commit its changes first.': '请先切换到待合并的分支并提交修改。',
  'Already merged.': '已合并。',
  'No common ancestor.': '没有共同的历史版本。',
  'Unexpected project data.': '项目数据异常。',
  'Unexpected held button.': '按键状态异常。',
  'Invalid branch world.': '分支电路无效。',
  'Invalid simulation state.': '仿真状态无效。',
  'Invalid simulation feedback.': '仿真反馈无效。',
  'Invalid project.': '项目无效。',
  'Invalid commit history.': '提交历史无效。',
  'Invalid branch history.': '分支历史无效。',
  'Missing active branch.': '缺少当前分支。',
  'Invalid stored lighting': '保存的光照数据无效',
  'Invalid stored light level': '保存的光照强度无效',
  'Invalid saved room': '保存的房间无效',
  'Invalid world dimensions, name or lighting': '尺寸、名称或光照设置无效',
  'Invalid component in world': '电路中有无效元件',
  'This component needs a 3D board': '此元件需要三维拼装板',
  'Invalid schematic pins': '原理图引脚无效',
  'Use the registered terminals for snap parts': '请使用拼装元件自带的接线端',
  'Invalid electrical value': '电气参数无效',
  'Unrecognized circuit format': '无法识别电路文件格式',
  'Unsupported or overlapping parts': '元件缺少支撑或相互重叠',
  'Invalid stored charge': '保存的电荷量无效',
  'Select at least one part': '请至少选择一个元件',
  'Include all supporting parts in the module': '请将所有支撑元件一并加入模块',
  'The selection changed. Select the parts again.': '选择已更改，请重新选择元件。',
  'Choose a module for this board type': '请选择适用于此电路类型的模块',
  'Too many parts for this board': '元件数量超出限制',
  'No clear space for this module. Free up space or use a larger board.':
    '没有足够的空间放置该模块。请腾出空间或使用更大的拼装板。',
  'Invalid physical driver. Include the linked part': '请同时选择与之相连的驱动元件',
  'Invalid physical fibre socket. Include both ends of the link':
    '请同时选择光纤两端的元件，每个接口只能连接一次',
  'Invalid physical driver loop': '驱动连接不能形成回路',
  'Expected a desktop placement list': '需要桌面版布局列表',
  'Desktop board exceeds 20000 parts': '桌面版布局超过 20000 个元件',
  'Desktop terminals must align with board posts': '桌面版接线端必须与底板上的接点对齐',
  'Desktop board exceeds the supported dimensions': '桌面版布局超出支持的尺寸',
  'Desktop placement files require a 3D board': '桌面版布局文件需要三维拼装板',
  'This layout uses web-only parts. Use Export to keep the full circuit.':
    '此布局使用了网页版专属元件。请选择“导出”保留完整电路。',
  'Invalid desktop part': '桌面版元件无效',
  'Another tab saved this world. Your changes are in a separate copy.':
    '其他标签页已保存此电路，你的修改已另存为副本。',
  'Wait for the current change to finish before switching.': '请等待当前修改完成后再切换。',
  'Could not load ngspice. Check the offline cache or reconnect.':
    '无法加载 ngspice，请检查离线缓存或重新连接。',
  'ngspice stopped responding. Check the circuit and try Run again.':
    'ngspice 无响应，请检查电路后重新运行。',
  'Could not connect to the simulation server. Kept the previous world.':
    '无法连接仿真服务器，已保留原电路。',
  'Connection lost. Reconnecting…': '连接中断，正在重新连接…',
  'The session expired. Continuing locally from the last confirmed change.':
    '会话已过期，正在本地从最后确认的修改继续。',
  'The server sent an incompatible board.': '服务器返回的电路不兼容。',
  'The server has an older version. Continuing locally with your latest changes.':
    '服务器版本较旧，将使用最新修改在本地继续。',
  'Invalid change': '修改无效',
  'Server unavailable. Check your connection.': '服务器不可用，请检查网络连接。',
  'Failed to fetch': '网络请求失败，请检查连接。',
  'Load failed': '加载失败',
  'Use the editor on this server.': '请使用此服务器上的编辑器。',
  'Library busy. Try again shortly.': '设计库繁忙，请稍后重试。',
  'Could not read or save this item.': '无法读取或保存此项。',
  'Invalid request or board.': '请求或电路无效。',
  'Malformed JSON.': 'JSON 格式有误。',
  'Use 3–32 letters (A–Z), digits, underscores or hyphens.':
    '请输入 3 至 32 个英文字母、数字、下划线或连字符。',
  'Use a password of 8–256 characters.': '请输入 8 至 256 个字符的密码。',
  'Username is already in use.': '用户名已被占用。',
  'Incorrect username or password.': '用户名或密码错误。',
  'Too many requests. Wait a minute.': '请求过于频繁，请一分钟后重试。',
  'Pause before stepping.': '请先暂停，再单步运行。',
  'Could not read this room.': '无法读取此房间。',
  'Invalid message, board or device parameters.': '消息、电路或元件参数无效。',
  'Sign in to continue.': '请先登录。',
  'Account changed. Reload the editor.': '账号已切换，请重新加载编辑器。',
  'Only the author can withdraw a publication.': '只有作者可以撤回作品。',
  'Editing is disabled.': '已禁止编辑。',
  'Expected assignment.': '请选择作业。',
  'Publication unavailable.': '此作品不可用。',
  'This version is out of date. Reload or save a copy.': '版本已过期，请重新加载或保存副本。',
  'Item too large to save.': '内容过大，无法保存。',
  'Storage limit reached for this collection.': '此集合的存储空间已满。',
  'Another edit arrived first. Restored the latest board.': '其他修改已先保存，已恢复最新电路。',
  'Room expired or unavailable. Check the invite or ask for a new link.':
    '房间已过期或不可用。请检查邀请或索取新链接。',
  'ngspice could not solve this circuit. Check the wiring and source values.':
    'ngspice 无法求解此电路，请检查接线和电源参数。',
  'ngspice could not solve this circuit. Check sources and connections.':
    'ngspice 无法求解此电路，请检查电源和接线。',
  'The server could not simulate this 3D world.': '服务器无法仿真此三维电路。',
  'Simulation failed.': '仿真失败。',
  'Solver failed': '求解失败',
  'Device is missing a terminal': '元件缺少接线端',
  'Simulation stopped before the end of a tick': '仿真在当前时间步结束前停止',
  'Charge exceeds the supported range': '电荷量超出支持范围',
  'Could not solve this circuit': '无法求解此电路',
}
export function message(text: string): string {
  if (language() === 'en' || !text) return text
  const value = text.replace(/^(?:Api)?Error: /, '')
  if (Object.hasOwn(chinese, value)) return chinese[value]
  if (value.endsWith(' Paused at the last complete tick.'))
    return (
      message(value.slice(0, -' Paused at the last complete tick.'.length)) + ' 已在上一个完整时间步暂停。'
    )
  if (value.startsWith('Invalid physical ')) return '物理参数无效，请检查元件和连接。'
  if (value.startsWith('Cannot open browser storage.')) return '无法打开浏览器存储空间，请检查浏览器设置。'
  if (value.startsWith('Invalid desktop placement at part '))
    return '桌面版布局中的第 ' + value.split(' ').pop() + ' 个元件放置无效'
  if (value.startsWith('Desktop part ')) return '请检查桌面版布局中的第 ' + value.split(' ')[2] + ' 个元件'
  if (value.startsWith('Missing or invalid result for ')) return '求解器结果缺失或无效'
  return value
}
