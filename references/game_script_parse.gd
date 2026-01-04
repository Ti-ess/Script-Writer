extends Node

# Orchestrates visual novel scripts: loads JSON data, animates dialogue, and notifies the
# host scene about transitions, alerts, and audio changes.

#TODO: Handlers and methods for feeling text node and energy meter nodes.

# Configurable node paths let the same script run standalone or inside an inline overlay.
@export var debug:bool = false
@export var active:bool = false
@export var vn_page_path:NodePath = NodePath("VnPage")
@export var text_box_path:NodePath = NodePath("TextBox")
@export var timer_path:NodePath = NodePath("Timer")
@export var end_icon_path:NodePath = NodePath("TextBox/NinePatchRect/EndString")
@export var left_actor_path:NodePath = NodePath("LeftActor")
@export var right_actor_path:NodePath = NodePath("RightActor")
@export var center_actor_path:NodePath = NodePath("CenterActor")
@export var background_path:NodePath = NodePath("Background")
@export var choices_path:NodePath = NodePath("Choices")
@export var screen_fade_path:NodePath = NodePath("screenFade")
@export var time_info_path:NodePath = NodePath("TimeInfo")
@export var camera_path:NodePath = NodePath("Camera2D")
@export var cursor_sfx_path:NodePath = NodePath("Cursor")
@export var select_sfx_path:NodePath = NodePath("Select")
@export var voice_player_path:NodePath = NodePath("Voice")
@export var debounce_timer_path:NodePath = NodePath("DebounceTimer")
@export var history_limit:int = 100

@onready var printLock:bool = true #TODO: Do I still need printlock?
@onready var inputLock:bool = false #Prevents the player's inputs form doing anything.
@onready var confirming:bool = false
@onready var debounceLockout:bool = false
@onready var testScript:String = "res://prototypes/testScript.json"
@onready var vnPage:Node = _resolve_node(vn_page_path)
@onready var NEXT:String = "#"
@onready var data = JSON.new()
@onready var CHOOSING:bool = false
@onready var TYPING:bool = false
@onready var history = [] #list of [speaker, speech]
@onready var speechBox = _resolve_node(text_box_path)
@onready var waitTimer:Timer = _resolve_node(timer_path) as Timer
@onready var endIcon = _resolve_node(end_icon_path)
@onready var leftActor = _resolve_node(left_actor_path)
@onready var rightActor = _resolve_node(right_actor_path)
@onready var centerActor = _resolve_node(center_actor_path)
@onready var background = _resolve_node(background_path)
@onready var choices = _resolve_node(choices_path)
@onready var screenFade = _resolve_node(screen_fade_path)
@onready var timeInfo = _resolve_node(time_info_path)
@onready var TOP = get_parent()
@onready var BGMFILENAME = ""
@onready var camera = _resolve_node(camera_path)
@onready var cameraTargetPosition:Vector2 = Vector2(0, 0)
@onready var debugI = 0
@onready var CURSORSE = _resolve_node(cursor_sfx_path)
@onready var SELECTSE = _resolve_node(select_sfx_path)
@onready var voicePlayer = _resolve_node(voice_player_path)
@onready var debounceTimerRef:Timer = _resolve_node(debounce_timer_path) as Timer

@onready var transitionType:String = ""
@onready var transitionPath:String = ""
@onready var transitionPosition:Vector3 = Vector3(0, 0, 0)
@onready var combatSpecificLocation:String = ""

@onready var alertText:String = ""

var _actor_lookup:Dictionary = {}
var _rumble_timer:Timer = null
var _rumble_looping:bool = false
var _rumble_loop_weak:float = 0.3
var _rumble_loop_strong:float = 0.7

signal requestBGMChange
signal requestTransition
signal sceneEnd
signal alertThrown
signal loadComplete
signal historyUpdated(history:Array)
signal controlCode(action:String, payload:Dictionary)

# Resolves optional child nodes while warning about missing wiring.
func _resolve_node(path:NodePath) -> Node:
	if path.is_empty():
		return null
	var node = get_node_or_null(path)
	if node == null:
		push_warning("VN scene missing node at path: %s" % path)
	return node

# Queues an alert for the host scene to display.
func throwAlert(newAlertText:String):
	alertText = newAlertText
	emit_signal("alertThrown")

# Broadcasts that the script reached a natural ending.
func signalSelfEnd():
	emit_signal("sceneEnd")

# Temporarily hides the textbox without destroying state.
func hideSpeechBox() -> void:
	if speechBox != null:
		speechBox.toggleShow(false)

# Makes the textbox visible again when dialogue resumes.
func showSpeechBox() -> void:
	if speechBox != null:
		speechBox.toggleShow(true)

# Blocks confirm/choice input while scripted actions play out.
func lockInput() -> void:
	inputLock = true

# Restores player control to the VN handler.
func unlockInput() -> void:
	inputLock = false

# Resets node state so the VN can be reused or hidden inline without leftovers.
func deactivate():
	self.visible = false
	print("deactivate vn")
	if leftActor != null:
		leftActor.visible = false
	if rightActor != null:
		rightActor.visible = false
	if centerActor != null:
		centerActor.visible = false
	if speechBox != null:
		speechBox.deactivate()
		_handle_controller_rumble_stop()
	data = JSON.new()
	if timeInfo != null:
		timeInfo.visible = false
	active = false

# Brings the VN interface on-screen and notifies listeners once assets are ready.
func activate():
	print("activate vn")
	self.visible = true
	if leftActor != null:
		leftActor.visible = true
	if rightActor != null:
		rightActor.visible = true
	if centerActor != null:
		centerActor.visible = true
	if background != null:
		background.visible = true
	active = true
	if speechBox != null:
		speechBox.active = true
		speechBox.activate()
	if timeInfo != null:
		timeInfo.visible = true
	emit_signal("loadComplete")

# Begins reading a VN JSON file from disk and kicks off execution.
func loadScript(resourcePath):
	print("Loading scene: %s"%resourcePath)
	readLines(resourcePath)

# Allows callers to provide pre-parsed VN data (e.g. from tools or caches).
func loadScriptFromResource(script:Dictionary):
	data = script
	readLines()

# Swaps the scene backdrop to match the script instructions.
func changeBackground(filename):
	if background == null:
		return
	background.texture = load(filename)

# Updates a portrait node referenced by the script key.
func changeActorImage(filename, key):
	var actor = _actor_lookup.get(key, null)
	if actor == null:
		push_warning("Unknown VN actor slot: %s" % key)
		return
	actor.loadTexture(filename)

#TODO Resource Manager doesn't support files beginning with 'res://' rn
#Oops!
func changeBGM(cell):
	# Emits a BGM change request and resumes with the returned next node.
	print("changeBGM")
	var filename = cell["resource"]
	if filename != BGMFILENAME:
		BGMFILENAME = filename
		print("VN REQUESTING " + BGMFILENAME)
		emit_signal("requestBGMChange")
	print("end changeBGM")
	print(cell)
	print(cell["next"])
	var n = await doLine(data["cells"][cell["next"]])
	print("n: " + n)
	return n

func displayChoices(line) -> String:
	# Builds a choice list, waits for selection, and returns the next node id.
	var c = line["choices"]
	#print("choices")
	var finalChoices = []
	print("Choices was " + str(choices))
	if choices == null:
		var newChoicesFromFile = load("res://uiSpecial/choices_VN.tscn")
		var newChoices = newChoicesFromFile.instantiate()
		newChoices.set_name("choices")
		self.add_child(newChoices)
		choices = newChoices
	for choice in c:
		if "requireType" in choice.keys():
			if checkRequires(choice):
				finalChoices.append(choice)
		else:
				finalChoices.append(choice)
	if choices != null:
		choices.addChoicesFromList(finalChoices)
		CHOOSING = true
		choices.visible = true
		await choices.choiceChosen
		var final = str(choices.NEXT)
		disposeOfChoices()
		return final
	return "-1"

func processDialogue(cell) -> String:
	# Handles focus/unfocus cues, optional voice playback, and textbox display.
	print("doing dialogue")
	if "focus" in cell.keys():
		if cell["focus"] == "left":
			if leftActor != null:
				leftActor.focusActor()
		elif cell["focus"] == "right":
			if rightActor != null:
				rightActor.focusActor()
		elif cell["focus"] == "center":
			if centerActor != null:
				centerActor.focusActor()
		else:
			if centerActor != null:
				centerActor.focusActor()
	if "unfocus" in cell.keys():
		for actor in cell["unfocus"]:
			if actor == "left":
				if leftActor != null:
					leftActor.unfocusActor()
			elif actor == "right":
				if rightActor != null:
					rightActor.unfocusActor()
			elif actor == "center":
				if centerActor != null:
					centerActor.unfocusActor()
			else:
				if centerActor != null:
					centerActor.unfocusActor()
	#get_node("CanvasLayer/SpeechBox/MarginContainer/HBoxContainer/Speech").set_text(cell["speech"])
	if "voice" in cell.keys():
		var audio = load("res://" + cell["voice"])
		if voicePlayer != null:
			voicePlayer.set_stream(audio)
			voicePlayer.play()
	drawTextinBox(cell["speech"], cell["speaker"])
	print("end dialogue")
	return cell["next"]

# Routes text to the textbox node for animated delivery.
func drawTextinBox(text:String="", speaker:String=""): #higher speed is slower
	print("drawing text")
	speechBox.sendMessage(text, speaker)
	_push_history_entry(speaker, text)

# Maintains a rolling transcript of spoken lines.
func _push_history_entry(speaker:String, text:String) -> void:
	var entry = [speaker, text]
	history.append(entry)
	if history_limit > 0 and history.size() > history_limit:
		history.remove_at(0)
	emit_signal("historyUpdated", history.duplicate(true))

# Validates a choice against a simple story flag requirement.
func checkFlagChoice(choice:Dictionary) -> bool:
	var flagName = choice["requires"]
	var flagValue = choice["requiredValue"]
	var flags = GLOBALS.storyFlags
	if not flags.has(flagName):
		return false
	if flags[flagName] == flagValue:
		return true
	else:
		return false

# Verifies inventory thresholds for gated choices.
func checkItemInventory(choice:Dictionary) -> bool:
	var item_name:String = choice.get("requires", "")
	var amount:int = int(choice.get("requiredAmount", 0))
	var comparison:String = choice.get("requiredRange", "greaterThan")
	if comparison == "greaterThan":
		return GLOBALS.checkInventoryAmountGreaterThan(item_name, amount)
	elif comparison == "lessThan":
		return GLOBALS.checkInventoryAmountLessThan(item_name, amount)
	elif comparison == "equalTo":
		return GLOBALS.checkInventoryAmountEqualTo(item_name, amount)
	elif comparison == "notEqualTo":
		return GLOBALS.checkInventoryAmountNotEqualTo(item_name, amount)
	return false

# Delegates stat comparisons to the global party helpers.
func checkStat(choice:Dictionary) -> bool:
	return GLOBALS.checkPartyActorAttribute(choice["actor"], choice["stat"], choice["requires"], choice["rangeType"])

# Compares the requested day-of-week condition against the current calendar.
func checkDayOfWeek(choice:Dictionary) -> bool:
	if choice["requiredRange"] == "greaterThan":
		return choice["requires"] < GLOBALS.dayOfWeek
	elif choice["requiredRange"] == "lessThan":
		return choice["requires"] > GLOBALS.dayOfWeek
	elif choice["requiredRange"] == "equalTo":
		return choice["requires"] == GLOBALS.dayOfWeek
	elif choice["requiredRange"] == "notEqualTo":
		return choice["requires"] != GLOBALS.dayOfWeek
	else:
		return false

func checkDoom(_choice:Dictionary) -> bool:#TODO: Hook into doom manager, hook doom manager into global state
	return false #query the global state for doom tier. Requires the doom manager to be passing that back

# Routes choice gating to the appropriate requirement check.
func checkRequires(choice:Dictionary) -> bool:
	var requireType:String = choice["requireType"]
	if requireType == "checkFlag":
		return checkFlagChoice(choice)
	elif requireType == "checkItemInventory":
		return checkItemInventory(choice)
	elif requireType == "checkStat":
		return checkStat(choice)
	elif requireType == "checkDayOfWeek":
		return checkDayOfWeek(choice)
	elif requireType == "checkDoom":
		return checkDoom(choice)
	return false #requires more work

# Branches to alternate nodes based on a single story flag.
func checkFlag(line) -> String:
	var flagName = line["flag"]
	#var flagValue = line["wantedValue"]
	if GLOBALS.checkStoryFlag(flagName):
		return line["nextTrue"]
	else:
		return line["nextFalse"]

# Plays a page-turn insert and waits for its completion.
func processPage(cell):
	print("pageBegin")
	if vnPage != null:
		if cell["resource"] == "test":
			vnPage.run()
		else:
			var newImage:Texture2D = load(cell["resource"])
			vnPage.setSelfImage(newImage)
			vnPage.run()
		await vnPage.pageTurn
	print("pageComplete")
	if waitTimer != null:
		waitTimer.wait_time = 1
		waitTimer.start()
	if screenFade != null:
		screenFade.hardBlack()
	if waitTimer != null:
		await waitTimer.timeout
	return await doLine(data["cells"][cell["next"]])

# Executes a fade in/out sequence before continuing to the referenced node.
func fadeScreen(cell):
	NEXT = "#"
	inputLock = true
	print("fadeScreenCell")
	if screenFade == null:
		return await doLine(data["cells"][cell["next"]])
	if screenFade.visible == false:
		screenFade.visible = true
	var fadeDuration = int(cell["time"])
	var fadeDirection = cell["direction"]
	if fadeDirection == "in":
		screenFade.fadeInSelf(fadeDuration)
		await screenFade.fadeComplete
		print("timeout ended")
	else:
		screenFade.fadeOutSelf(fadeDuration)
		await screenFade.fadedComplete
		print("timeout ended")
	print("fadeNext: " + data["cells"][cell["next"]]["next"])
	var f = await doLine(data["cells"][cell["next"]])
	print("f: " + f)
	print("end fade screen")
	inputLock = false
	return f

# Waits a scripted amount of time before resuming dialogue flow.
func pauseProgress(line) -> String:
	print("pauseProgress")
	var waitTimeInSecs = float(line["time"]) / 60
	if waitTimer != null:
		waitTimer.wait_time = waitTimeInSecs
		waitTimer.start()
		await waitTimer.timeout
	return line["next"]

# Adds or removes party members, branching on success state.
func changeParty(line:Dictionary) -> String:
	print("changeParty")
	var actorName = line["actor"]
	var wasSuccessful = true
	var n = ""
	if line["changeType"] == "add":
		wasSuccessful = GLOBALS.addActorByName(actorName)
	elif line["changeType"] == "remove":
		GLOBALS.removeActorByName(actorName)
	if wasSuccessful:
		print("--PARTY ADD WAS SUCCESSFUL--")
		n = line["next"]["wasSuccessful"]
	else:
		print("--PARTY ADD WAS UNSUCCESSFUL--")
		n = line["next"]["wasUnsuccessful"]
	return await doLine(data["cells"][str(n)])

# Dispatches VN node instructions and returns the identifier for the next node.
func doLine(line):
	print("line index: " + str(line["index"]))
	var next = NEXT
	CHOOSING = false
	if line["nodeType"] == "dialogue":
		next = processDialogue(line)
	elif line["nodeType"] == "page":
		next = await processPage(line)
	elif line["nodeType"] == "fade":
		next = await fadeScreen(line) 
	elif line["nodeType"] == "choice":
		next = await displayChoices(line)
	elif line["nodeType"] == "checkFlag":
		next = await doLine(data["cells"][checkFlag(line)])
	elif line["nodeType"] == "focusActor":
		var actor = get_node(line["actor"])
		if actor.visible == true:
			actor.focusActor()
		else:
			actor.fadeInSprite()
			actor.focusActor()
		next = line["next"]
	elif line["nodeType"] == "changeActorImage":
		changeActorImage(line["image"], line["actor"])
		next = line["next"]
	elif line["nodeType"] == "changeBackground":
		changeBackground(line["image"])
		next = line["next"]
	elif line["nodeType"] == "changeBGM":
		next = await changeBGM(line)
		print("BGMNEXT: " + next)
	elif line["nodeType"] == "changeFlag":
		GLOBALS.setStoryFlag(line["flag"], line["isTrue"], line["amount"], line["stage"])
		next = await doLine(data["cells"][str(line["next"])])
	elif line["nodeType"] == "changeCents":
		GLOBALS.addMoney(line["value"])
		next = line["next"]
	elif line["nodeType"] == "changeInventory":
		GLOBALS.changeInventory(line["item"], line["value"])
		next = line["next"]
	elif line["nodeType"] == "changeStat":
		GLOBALS.changePartyActorAttribute(line["actor"], line["stat"], line["value"])
		next = line["next"]
	elif line["nodeType"] == "changeDayOfWeek":
		GLOBALS.dayOfWeek = line["value"]
		next = line["next"]
	elif line["nodeType"] == "changeDoom":
		GLOBALS.doom = line["value"]
		next = line["next"]
	elif line["nodeType"] == "goToMap":
		transitionType = "LargeMap"
		var map = line["mapName"]
		if map == "":
			transitionPath = "DEBUG"
			transitionPosition = Vector3(0, 0, 0)
		else:
			transitionPath = map
			var pos_data = line.get("position", [])
			if pos_data is Array and pos_data.size() >= 3:
				transitionPosition = Vector3(pos_data[0], pos_data[1], pos_data[2])
			else:
				transitionPosition = Vector3.ZERO
		emit_signal("requestTransition")
		if alertText != "":
			throwAlert(alertText)
		return "-1"
	elif line["nodeType"] == "deferAlert":
		alertText = line["alertText"]
		next = await doLine(data["cells"][line["next"]])
	elif line["nodeType"] == "changeParty":
		next = await changeParty(line)
	print("Next is: " + str(next))
	return next

# Loads JSON data if needed, applies scene defaults, then begins execution at startLine.
func readLines(filename="-1", startLine=0):
	#open a json file
	if filename != "-1":
		print("Script file: %s"%(filename))
		var file = FileAccess.open(filename, FileAccess.READ)
		var json = file.get_as_text()
		if typeof(data) != 27:
			var parse_err = data.parse(json)
			if parse_err != OK:
				print("Error parsing JSON")
				return
			data = data.data
	if data["background"] != "":
		changeBackground(data["background"])
	if data["BGM"] != "":
		changeBGM(data["BGM"])
	for key in data["actors"]:
		if data["actors"][key] != "":
			changeActorImage(data["actors"][key], key)
	showSpeechBox()
	NEXT = await doLine(data["cells"][str(startLine)])

# Prepares actor lookup tables and initial visibility for the VN scene.
func _ready():
	_actor_lookup.clear()
	if leftActor != null:
		_actor_lookup["LeftActor"] = leftActor
	if rightActor != null:
		_actor_lookup["RightActor"] = rightActor
	if centerActor != null:
		_actor_lookup["CenterActor"] = centerActor
	var alt_left = get_node_or_null("LeftActor_")
	if alt_left != null:
		_actor_lookup["LeftActor_"] = alt_left
	var alt_right = get_node_or_null("RightActor_")
	if alt_right != null:
		_actor_lookup["RightActor_"] = alt_right
	var alt_center = get_node_or_null("CenterActor_")
	if alt_center != null:
		_actor_lookup["CenterActor_"] = alt_center
	if self.debug == true:
		activate()
	if leftActor != null:
		leftActor.visible = false
		leftActor.unfocusActor()
	if rightActor != null:
		rightActor.visible = false
		rightActor.unfocusActor()
	if centerActor != null:
		centerActor.visible = false
		centerActor.unfocusActor()
	hideSpeechBox()
	if speechBox != null:
		speechBox.control_code_emitted.connect(_on_text_box_control_code_emitted)

# Clears any spawned choice UI to keep the tree tidy between branches.
func disposeOfChoices():
	if choices == null:
		return
	if choices.has_method("cleanChoices"):
		choices.cleanChoices()
	choices.visible = false
	CHOOSING = false

# run readLines when the A button is pressed
# Handles confirm/choice navigation while respecting debounce and typing state.
func _input(event):
	#print("VN Scene could see input event")
	if active == true and inputLock == false:
		if event.is_action_pressed("start"):
			print("Start Pressed!")
		if event.is_action_pressed("confirm") and NEXT != "#":
			print("VN Confirm")
			if NEXT == "-1":
				debounceLockout = false
			print("Debounce lockout: " + str(debounceLockout))
			print("TYPING: " + str(TYPING))
			if debounceLockout == false and TYPING == false:
				if NEXT != "-1" and NEXT != "#":
					if CHOOSING == true:
						if SELECTSE != null:
							SELECTSE.play()
						if choices != null:
							NEXT = choices.getNext()
					else:
						if CURSORSE != null:
							CURSORSE.play()
					print("DOING " + str(NEXT))
					NEXT = await doLine(data["cells"][str(NEXT)])
					print("NEXT " + str(NEXT))
					var debounceTimer = debounceTimerRef
					confirming = true
					if debounceTimer != null:
						debounceTimer.start()
					confirming = false
					debounceLockout = true
					if NEXT == "-1":
						TYPING = false
				elif NEXT == "-1":
					print("END")
					if speechBox != null:
						speechBox.hideForNow()
					signalSelfEnd()
				else:
					if alertText != "":
						throwAlert(alertText)
					print("END")
					if speechBox != null and speechBox.showing:
						speechBox.hideForNow()
					signalSelfEnd()
			elif debounceLockout == false and TYPING == true:
				if CURSORSE != null:
					CURSORSE.play()
				if speechBox != null:
					speechBox.showAllNow()
				TYPING = false
		if event.is_action_pressed("up") and CHOOSING == true:
			if debounceLockout == false:
				if CURSORSE != null:
					CURSORSE.play()
				print("up")
				var debounceTimer = debounceTimerRef
				if debounceTimer != null:
					debounceTimer.start()
				debounceLockout = true
		if event.is_action_pressed("down") and CHOOSING == true:
			if debounceLockout == false:
				if CURSORSE != null:
					CURSORSE.play()
				print("down")
				var debounceTimer = debounceTimerRef
				if debounceTimer != null:
					debounceTimer.start()
				debounceLockout = true

# Unlocks input after the debounce timer completes.
func _on_text_timer_timeout() -> void:
	print("TIMER")

# Reserved for future per-frame logic (currently unused).
func _process(delta):
	if delta:
		pass

# Releases the debounce lock so the next input press is accepted.
func _on_debounce_timer_timeout():
	print("dblockout")
	debounceLockout = false
	
# Choice buttons call this to feed the selected branch back into the main loop.
func chooseChoice(returnNumber) -> String:
	NEXT = returnNumber
	return returnNumber

# Expands inline tokens (e.g. currency) within dialogue text.
func escaper(S:String) -> String:
	if "[Cents]" in S:
		S = S.replace("[Cents]", str(GLOBALS.cents))
	return S

# Returns a copy of the recent dialogue history; optionally limit the number of entries.
func get_dialogue_history(limit:int = -1) -> Array:
	if limit >= 0:
		var from_index = max(0, history.size() - limit)
		return history.slice(from_index, history.size())
	return history.duplicate(true)

# Clears the stored dialogue history and notifies listeners.
func clear_dialogue_history() -> void:
	history.clear()
	emit_signal("historyUpdated", history.duplicate(true))

# Exposes whether the VN scene thinks it is currently active.
func showActivity():
	return self.active

# Textbox callback once all characters are revealed.
func _on_text_box_done_typing() -> void:
	self.TYPING = false

# Textbox callback when character printing starts.
func _on_text_box_began_typing() -> void:
	self.TYPING = true

func _on_text_box_control_code_emitted(action:String, payload:Dictionary) -> void:
	match action:
		"camera_shake":
			_handle_camera_shake(payload)
		"screen_flash":
			_handle_screen_flash()
		"controller_rumble":
			_handle_controller_rumble(payload)
		"controller_rumble_stop":
			_handle_controller_rumble_stop()
		"camera_tint":
			_handle_camera_tint(payload)
		"camera_tint_clear":
			_handle_camera_tint_clear()
		"play_sound":
			_handle_play_sound(payload)
		"page_request":
			_handle_page_request(payload)
		_:
			pass
	emit_signal("controlCode", action, payload)

func _handle_camera_shake(payload:Dictionary) -> void:
	if camera == null or not camera.has_method("shakeCamera"):
		return
	var duration:float = max(0.05, float(payload.get("duration", 0.45)))
	var intensity:float = max(0.0, float(payload.get("intensity", 1.0)))
	camera.shakeCamera(duration, intensity)

func _handle_screen_flash() -> void:
	if camera == null or not camera.has_method("screenFlash"):
		return
	camera.screenFlash()

func _handle_controller_rumble(payload:Dictionary) -> void:
	if not GLOBALS.vibrationEnabled:
		_handle_controller_rumble_stop()
		return
	var weak_strength:float = clamp(float(payload.get("weak", 0.3)), 0.0, 1.0)
	var strong_strength:float = clamp(float(payload.get("strong", 0.7)), 0.0, 1.0)
	var duration:float = float(payload.get("duration", 0.3))
	if duration < 0:
		_rumble_looping = true
		duration = 0.2
		_ensure_rumble_timer()
		_rumble_timer.wait_time = max(0.05, abs(duration))
		_rumble_timer.start()
		_rumble_loop_weak = weak_strength
		_rumble_loop_strong = strong_strength
	else:
		_rumble_looping = false
		if _rumble_timer != null:
			_rumble_timer.stop()
	Input.start_joy_vibration(0, weak_strength, strong_strength, max(duration, 0.05))

func _handle_controller_rumble_stop() -> void:
	_rumble_looping = false
	if _rumble_timer != null:
		_rumble_timer.stop()
	Input.stop_joy_vibration(0)

func _ensure_rumble_timer() -> void:
	if _rumble_timer != null:
		return
	_rumble_timer = Timer.new()
	_rumble_timer.one_shot = false
	add_child(_rumble_timer)
	_rumble_timer.timeout.connect(_on_rumble_timer_timeout)

func _on_rumble_timer_timeout() -> void:
	if not _rumble_looping:
		if _rumble_timer != null:
			_rumble_timer.stop()
		return
	Input.start_joy_vibration(0, _rumble_loop_weak, _rumble_loop_strong, max(_rumble_timer.wait_time, 0.05))

func _handle_camera_tint(payload:Dictionary) -> void:
	if camera == null:
		return
	if not camera.has_method("setCameraTargetTint"):
		return
	var tint_color = payload.get("color", Color(1, 1, 1, 0))
	if typeof(tint_color) != TYPE_COLOR:
		tint_color = Color(1, 1, 1, 0)
	var duration:float = max(0.0, float(payload.get("time", 0.5)))
	camera.setCameraTargetTint(tint_color, duration)

func _handle_camera_tint_clear() -> void:
	if camera == null or not camera.has_method("setCameraTargetTint"):
		return
	camera.setCameraTargetTint(Color(1, 1, 1, 0), 0.3)

func _handle_play_sound(payload:Dictionary) -> void:
	var path:String = payload.get("path", "")
	if path == "":
		return
	var resource_path := path
	if not resource_path.begins_with("res://"):
		resource_path = "res://" + resource_path
	var stream:AudioStream = load(resource_path)
	if stream == null or not (stream is AudioStream):
		push_warning("VN control code sound not found: %s" % resource_path)
		return
	var player := AudioStreamPlayer.new()
	player.stream = stream
	player.bus = "SFX"
	add_child(player)
	player.finished.connect(player.queue_free)
	player.play()

func _handle_page_request(payload:Dictionary) -> void:
	if vnPage == null:
		return
	var page_id:String = payload.get("page", "")
	if page_id == "":
		return
	if page_id == "test":
		vnPage.run()
		return
	var resource_path := page_id
	if not resource_path.begins_with("res://"):
		resource_path = "res://" + resource_path
	var texture:Texture2D = load(resource_path)
	if texture == null:
		push_warning("VN page image missing: %s" % resource_path)
		return
	vnPage.setSelfImage(texture)
	vnPage.call_deferred("run")
