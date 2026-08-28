# Display the IPv4 address of en0 on the desktop
# Place this folder in ~/Library/Application Support/Übersicht/widgets/

POSITION_KEY = 'ip-widget-position'

position = null
isDragging = false
dragStart = { x: 0, y: 0, posX: 0, posY: 0 }
widgetEl = null
listenersAttached = false

loadPosition = ->
  return if position?
  try
    saved = localStorage.getItem(POSITION_KEY)
    position = if saved then JSON.parse(saved) else null
  catch err
    position = null

savePosition = ->
  try
    localStorage.setItem(POSITION_KEY, JSON.stringify(position))
  catch err
    # ignore

startDrag = (e, domEl) ->
  isDragging = true
  rect = domEl.getBoundingClientRect()

  # 从 right 定位切换到 left 定位，方便拖动
  domEl.style.right = 'auto'
  domEl.style.left = rect.left + 'px'
  domEl.style.top = rect.top + 'px'

  dragStart =
    x: e.clientX
    y: e.clientY
    posX: rect.left
    posY: rect.top

  inner = domEl.querySelector('.ip-widget')
  inner.style.cursor = 'grabbing' if inner

  document.addEventListener('mousemove', onDrag)
  document.addEventListener('mouseup', stopDrag)

onDrag = (e) ->
  return unless isDragging
  return unless widgetEl
  newLeft = dragStart.posX + (e.clientX - dragStart.x)
  newTop = dragStart.posY + (e.clientY - dragStart.y)
  widgetEl.style.left = newLeft + 'px'
  widgetEl.style.top = newTop + 'px'

stopDrag = ->
  isDragging = false
  document.removeEventListener('mousemove', onDrag)
  document.removeEventListener('mouseup', stopDrag)
  if widgetEl
    rect = widgetEl.getBoundingClientRect()
    position = { x: rect.left, y: rect.top }
    savePosition()
    inner = widgetEl.querySelector('.ip-widget')
    inner.style.cursor = 'grab' if inner

command: "ifconfig en0 | awk '/inet / {print $2}'"

refreshFrequency: 30000 # ms

render: (output) ->
  ip = if output.trim() then output.trim() else "Offline"
  """
  <div class="ip-widget">
    <div class="ip-label">en0 IP</div>
    <div class="ip-value">#{ip}</div>
  </div>
  """

update: (output, domEl) ->
  loadPosition()
  widgetEl = domEl

  # 应用保存的位置（拖动过程中不应用，避免跳回）
  if position and not isDragging
    domEl.style.right = 'auto'
    domEl.style.left = position.x + 'px'
    domEl.style.top = position.y + 'px'

  # 只绑定一次事件
  unless listenersAttached
    inner = domEl.querySelector('.ip-widget')
    if inner
      inner.addEventListener('mousedown', (e) -> startDrag(e, domEl))
      inner.style.cursor = 'grab'
      listenersAttached = true

style: """
  top: 20px
  right: 20px
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif

  .ip-widget
    background: rgba(0, 0, 0, 0.55)
    backdrop-filter: blur(10px)
    -webkit-backdrop-filter: blur(10px)
    border-radius: 12px
    padding: 12px 18px
    color: #ffffff
    text-align: center
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25)
    border: 1px solid rgba(255, 255, 255, 0.12)
    user-select: none

  .ip-label
    font-size: 11px
    text-transform: uppercase
    letter-spacing: 1px
    opacity: 0.7
    margin-bottom: 4px

  .ip-value
    font-size: 18px
    font-weight: 600
    font-variant-numeric: tabular-nums
"""
