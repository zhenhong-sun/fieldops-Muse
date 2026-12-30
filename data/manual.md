# FieldOps Copilot Synthetic Maintenance Manual

> SYNTHETIC DATA: This manual was invented for an offline decision-support demo.
> It does not describe any real plant, customer site, or PLC program.
> Always follow the real equipment manufacturer's manual and site safety rules.

# Chapter 1 - Chilled Water Pump

## [MAN-1.1] Pump Motor Overload Trip - Bearing Wear and Mechanical Binding

- Equipment: CHWP-01 (Chilled Water Pump)
- Symptoms / keywords: overload trip, motor current high, bearing hot, shaft stiff, bearing noise, 过载跳闸, 轴承发热, 电机电流高
- Likely cause: Pump motor overload trip caused by bearing wear and mechanical binding of the pump shaft
- 可能原因： 水泵轴承磨损、泵轴机械卡滞，导致电机过载跳闸
- Related IO: CHWP01_CURR, CHWP01_BRG_T, CHWP01_TRIP
- Related alarms: ALM-001
- Checks: Record motor current trend (CHWP01_CURR) and overload relay trip setting before resetting; After lockout/tagout, rotate the shaft by hand and feel for stiffness, grinding or tight spots; Measure bearing housing temperature and compare with the sister pump; Check bearing lubrication condition and listen with a mechanic stethoscope for grinding noise
- 检查步骤： 记录电机电流趋势（CHWP01_CURR）及过载继电器整定值，不要直接复位; 停机上锁挂牌后，手动盘车感受是否卡滞、有无研磨感; 测量轴承座温度并与备用泵对比; 检查轴承润滑状况，用听诊棒听有无研磨异响
- Tools: Clamp meter （钳形电流表）; Infrared thermometer （红外测温仪）; Mechanic stethoscope （机械听诊棒）
- Safety: Do not repeatedly reset and restart an overload trip; find the mechanical cause first.

Worn pump bearings increase friction torque, so motor current rises steadily until the thermal overload relay trips. A hot, noisy bearing housing and a shaft that is stiff to rotate by hand (after isolation) are the classic field signs.

## [MAN-1.2] Pump Cavitation - Clogged Suction Strainer and Low Suction Pressure

- Equipment: CHWP-01 (Chilled Water Pump)
- Symptoms / keywords: cavitation, gravel noise, suction pressure low, strainer, discharge pressure fluctuating, 汽蚀, 吸入压力低, 过滤器堵塞
- Likely cause: Pump cavitation from low suction pressure due to a clogged suction strainer
- 可能原因： 吸入过滤器堵塞导致吸入压力过低，水泵发生汽蚀
- Related IO: CHWP01_SUCT_P, CHWP01_DISCH_P, CHWP01_VIB
- Related alarms: ALM-002
- Checks: Compare suction and discharge pressure (CHWP01_SUCT_P, CHWP01_DISCH_P) with commissioning values; Inspect and clean the suction strainer, noting debris type and quantity; Verify suction isolation valve is fully open and the expansion tank pressure is correct; After cleaning, confirm noise disappears and pressures stabilise
- 检查步骤： 对比吸入/排出压力（CHWP01_SUCT_P、CHWP01_DISCH_P）与调试记录; 检查并清洗吸入过滤器，记录杂质类型和数量; 确认吸入隔离阀全开、膨胀水箱压力正常; 清洗后确认异响消失、压力稳定
- Tools: Pressure gauge set （压力表组）; Strainer spanner and bucket （过滤器扳手与水桶）; Vibration pen （测振笔）
- Safety: Isolate and drain the strainer section before opening; hot/cold water under pressure can spray.

When suction pressure falls below the vapour pressure margin, vapour bubbles form at the impeller eye and collapse downstream, producing a gravel-like noise, vibration and unstable discharge pressure. A clogged suction strainer is the most common cause in chilled water loops.

## [MAN-1.3] Pump Mechanical Seal Leakage at the Shaft

- Equipment: CHWP-01 (Chilled Water Pump)
- Symptoms / keywords: seal leak, water pooling, drip tray, leak detector, shaft seal, 机械密封漏水, 泵房积水, 漏水报警
- Likely cause: Mechanical seal failure causing chilled water leakage at the pump shaft seal
- 可能原因： 机械密封失效，泵轴密封处漏水
- Related IO: CHWP01_SEAL_LEAK, CHWP01_RUN
- Related alarms: ALM-003
- Checks: Quantify leak rate (drops per minute) and photograph the seal area; Check seal flush / quench line is open and not blocked; Inspect for shaft sleeve scoring and coupling misalignment that accelerates seal wear; Plan seal replacement during a shutdown window; keep drip tray drained meanwhile
- 检查步骤： 记录漏水速率（滴/分钟）并拍照存档; 检查密封冲洗管路是否畅通; 检查轴套磨损与联轴器对中情况; 安排停机窗口更换机械密封，期间保持接水盘排水畅通
- Tools: Torch and inspection mirror （手电与检查镜）; Dial indicator for alignment （百分表）; Absorbent pads （吸水垫）
- Safety: Wet floors are a slip and electrical hazard; keep water away from motor terminal box.

A worn or cracked mechanical seal face lets chilled water escape along the shaft. A few drops per minute can be normal on some designs, but a steady drip, spray or a full drip tray indicates seal failure that will worsen and can damage bearings.

## [MAN-1.4] Pump Fails to Start - Starter Control Circuit Open

- Equipment: CHWP-01 (Chilled Water Pump)
- Symptoms / keywords: fails to start, does not start, contactor does not pull in, start command, no current, 无法启动, 接触器不吸合, 启动命令无响应
- Likely cause: Motor starter control circuit open due to a failed start relay contact, so the pump does not start
- 可能原因： 启动继电器触点失效导致控制回路断开，水泵无法启动
- Related IO: CHWP01_START_CMD, CHWP01_RUN, CHWP01_CURR
- Related alarms: ALM-004
- Checks: Confirm start command output CHWP01_START_CMD is actually on at the PLC; With a qualified electrician, measure control voltage at the contactor coil during a start attempt; Check overload relay auxiliary contact and start relay contact continuity (isolated); Inspect control wiring terminals for looseness or heat discolouration
- 检查步骤： 确认 PLC 启动输出 CHWP01_START_CMD 确实已输出; 由合格电工在启动瞬间测量接触器线圈控制电压; 断电后检查过载继电器辅助触点与启动继电器触点通断; 检查控制线端子是否松动或发热变色
- Tools: Multimeter （万用表）; Control circuit schematic （控制原理图）; Insulated screwdriver set （绝缘螺丝刀）
- Safety: Control circuit testing is electrical work: qualified person only, prove dead before touching conductors.

If the start command output is on but the contactor never pulls in, the break is usually in the control circuit: start relay contact, overload relay auxiliary contact, selector switch or a loose control wire. Main power is normally present; the coil simply never gets energised.

## [MAN-1.5] Discharge Check Valve Stuck - Low Flow at High Differential Pressure

- Equipment: CHWP-01 (Chilled Water Pump)
- Symptoms / keywords: check valve, flow low, differential pressure high, valve stuck, 止回阀卡滞, 流量低, 压差高
- Likely cause: Discharge check valve stuck partially closed, restricting flow and raising pump differential pressure
- 可能原因： 排出止回阀卡在半关位置，流量受限、泵压差升高
- Related IO: CHWP01_DISCH_P, CHWP01_SUCT_P, CHWP01_FLOW_SW
- Related alarms: ALM-005
- Checks: Trend suction/discharge pressure and flow against the pump curve operating point; Listen at the check valve body during start/stop for disc movement or slam; Compare with the standby pump on the same header to isolate valve vs system restriction; Plan internal inspection of the check valve during isolation; photograph disc and hinge
- 检查步骤： 将吸入/排出压力与流量对照水泵曲线工作点; 启停时在止回阀阀体处听阀瓣动作或撞击声; 切换备用泵在同一母管对比，区分阀门与系统阻力; 安排隔离后开阀检查阀瓣与铰链并拍照
- Tools: Pressure gauge set （压力表组）; Mechanic stethoscope （机械听诊棒）; Pump curve datasheet （水泵曲线）
- Safety: Never open a pressurised valve body; isolate, drain and prove zero pressure first.

A check valve disc stuck partially closed acts as a permanent restriction: discharge pressure rises, delivered flow falls, and the disc may slam with a metallic clunk at pump stop. Debris or a broken hinge pin are typical root causes.

# Chapter 2 - Air Handling Unit

## [MAN-2.1] AHU Filter Clogged - High Filter Differential Pressure

- Equipment: AHU-01 (Air Handling Unit)
- Symptoms / keywords: filter DP, filter differential pressure, filter clogged, airflow reduced, filter dirty, 过滤器压差高, 过滤器堵塞, 风量下降
- Likely cause: AHU filter clogged with dust, causing high filter differential pressure and reduced airflow
- 可能原因： AHU 过滤器积尘堵塞，过滤器压差高、风量下降
- Related IO: AHU01_FILTER_DP, AHU01_DUCT_P, AHU01_SF_SPEED
- Related alarms: ALM-006
- Checks: Read filter DP (AHU01_FILTER_DP) and compare with the 250 Pa change-out limit; Visually inspect filter media for dust loading, moisture or collapse; Check DP transmitter sensing tubes are connected and not blocked; Replace filters as a set, record date and initial DP after change
- 检查步骤： 读取过滤器压差（AHU01_FILTER_DP），与 250 Pa 更换限值对比; 目视检查滤料积尘、受潮或塌陷情况; 检查压差变送器取压管是否连接正常、无堵塞; 整组更换过滤器，记录日期与更换后初始压差
- Tools: Manometer （微压计）; Replacement filter set （备用过滤器）; Torch （手电）
- Safety: Stop the fan and isolate before opening filter access doors; doors can slam under pressure.

As filter media load with dust, pressure drop across the filter bank rises and the fan must work harder for the same airflow. Beyond the final resistance (typically 250 Pa here) filters should be replaced, not cleaned, and the DP transmitter sensing lines checked for blockage.

## [MAN-2.2] Cooling Coil Control Valve Stuck Closed - Warm Supply Air

- Equipment: AHU-01 (Air Handling Unit)
- Symptoms / keywords: supply air warm, cooling coil valve, valve stuck closed, actuator, discharge air temperature high, 送风温度高, 冷水阀卡死, 执行器故障
- Likely cause: Chilled water cooling coil control valve stuck closed due to actuator failure, so supply air stays warm
- 可能原因： 冷水盘管控制阀执行器失效、阀门卡在关闭位置，送风温度偏高
- Related IO: AHU01_CCV_CMD, AHU01_CCV_FB, AHU01_DAT
- Related alarms: ALM-007
- Checks: Compare valve command AHU01_CCV_CMD with position feedback AHU01_CCV_FB over a forced stroke test by the operator; Check actuator power supply and control signal at the actuator terminals; Inspect linkage / stem for mechanical binding or a slipped coupling; Measure coil inlet/outlet pipe temperatures to confirm no chilled water flow
- 检查步骤： 对比阀门命令 AHU01_CCV_CMD 与位置反馈 AHU01_CCV_FB，做行程测试; 检查执行器供电与控制信号; 检查连杆/阀杆是否卡滞或联轴器打滑; 测盘管进出水管温度，确认无冷水流动
- Tools: Multimeter （万用表）; Infrared thermometer （红外测温仪）; Adjustable wrench （活动扳手）
- Safety: Manual valve operation only by authorised operator; do not force a seized stem with excessive torque.

When valve command and position feedback disagree persistently, the actuator, linkage or valve stem is stuck. The coil then receives no chilled water and discharge air temperature rises despite a healthy chiller plant.

## [MAN-2.3] Discharge Air Temperature Sensor Drift

- Equipment: AHU-01 (Air Handling Unit)
- Symptoms / keywords: temperature sensor drift, reading lower than actual, discharge air temperature, sensor offset, 温度传感器漂移, 读数偏低, 送风温度不准
- Likely cause: Discharge air temperature sensor drift reading lower than actual, causing insufficient cooling
- 可能原因： 送风温度传感器漂移、读数低于实际值，导致制冷不足
- Related IO: AHU01_DAT, AHU01_RAT
- Related alarms: ALM-008
- Checks: Measure duct air temperature with a calibrated handheld probe beside the sensor; Compare AHU01_DAT with return air and zone temperature trends for plausibility; Inspect sensor probe for moisture, damage or poor immersion in the airstream; Replace or recalibrate the sensor and record as-found offset
- 检查步骤： 用校准过的手持温度计在传感器旁测风道温度对比; 对比 AHU01_DAT 与回风、区域温度趋势是否合理; 检查探头是否受潮、损坏或插入深度不足; 更换或重新校准传感器，记录发现时的偏差
- Tools: Calibrated handheld thermometer （校准手持温度计）; Multimeter （万用表）
- Safety: Duct access panels: fan isolated or work under permit; mind sharp sheet-metal edges.

Aged or moisture-affected temperature sensors drift gradually, so the controller believes the supply air is colder than it really is and under-cools the building. Cross-checking with a calibrated handheld probe at the same location is the decisive test.

## [MAN-2.4] Duct Static Pressure Sensing Tube Disconnected

- Equipment: AHU-01 (Air Handling Unit)
- Symptoms / keywords: duct static pressure, sensing tube, pressure reading low, fan speed hunting, 风道静压, 取压管脱落, 转速振荡
- Likely cause: Duct static pressure sensing tube disconnected, causing false low pressure reading and fan speed hunting
- 可能原因： 风道静压取压管脱落，压力读数假性偏低、风机转速振荡
- Related IO: AHU01_DUCT_P, AHU01_SF_SPEED, VFD01_FREQ
- Related alarms: ALM-009
- Checks: Inspect both sensing tubes at the transmitter and duct taps for disconnection or kinks; Measure duct static pressure with a manometer at a test port and compare with AHU01_DUCT_P; Check tube ends for dust blockage or condensed water; Reconnect with barbed fittings and cable-tie; verify reading returns to 450-550 Pa band
- 检查步骤： 检查变送器与风道取压口两端取压管是否脱落或折弯; 用微压计在测试孔测风道静压，与 AHU01_DUCT_P 对比; 检查管口是否积尘或积水; 重新连接并扎紧，确认读数回到 450-550 Pa 区间
- Tools: Manometer （微压计）; Silicone sensing tube （硅胶取压管）; Cable ties （扎带）
- Safety: Over-pressurised ducts can damage dampers; reduce fan speed manually via operator if noise is severe.

If the high-pressure sensing tube falls off the transmitter or duct tap, the controller sees near-zero duct pressure and drives the fan to maximum, causing noise, energy waste and hunting. The tube is often found hanging loose behind the AHU panel.

## [MAN-2.5] Freeze Protection Thermostat Trip - Low Coil Temperature

- Equipment: AHU-01 (Air Handling Unit)
- Symptoms / keywords: freeze stat, freeze protection, coil temperature low, outdoor air damper, 防冻跳闸, 盘管温度低, 新风阀
- Likely cause: Freeze protection thermostat tripped due to low coil temperature from excessive cold outdoor air intake
- 可能原因： 室外冷空气进风过多导致盘管温度过低，防冻温控器跳闸
- Related IO: AHU01_FREEZE, AHU01_OA_DMP, AHU01_DAT
- Related alarms: ALM-010
- Checks: Record outdoor air temperature and damper command/feedback at time of trip; Inspect coil face for frost pattern and check for water leaks (burst tube risk); Test freeze stat capillary routing and trip point per manufacturer procedure; Verify outdoor air damper closes fully and seals; check preheat coil operation
- 检查步骤： 记录跳闸时室外温度与新风阀命令/反馈; 检查盘管表面结霜情况及有无漏水（爆管风险）; 按厂家程序测试防冻温控器毛细管布置与跳闸点; 确认新风阀能全关密封，检查预热盘管工作情况
- Tools: Infrared thermometer （红外测温仪）; Multimeter （万用表）; Torch （手电）
- Safety: Never bypass a freeze stat to keep the fan running; a burst coil causes major water damage.

The freeze stat is a safety device that stops the fan and closes the outdoor air damper when coil face temperature approaches freezing, protecting the water coil from bursting. Trips in cold weather usually mean too much outdoor air, a leaking damper or a failed preheat coil.

## [MAN-2.6] Supply Fan Belt Slip - Low Airflow at Normal Motor Speed

- Equipment: AHU-01 (Air Handling Unit)
- Symptoms / keywords: belt slipping, belt worn, fan speed low, airflow low, squealing, 皮带打滑, 风量低, 皮带异响
- Likely cause: AHU supply fan belt slipping and worn, reducing fan speed and airflow
- 可能原因： AHU 送风机皮带打滑磨损，风机转速与风量下降
- Related IO: AHU01_DUCT_P, VFD01_FREQ, VFD01_CURR
- Related alarms: ALM-011
- Checks: Compare motor speed, fan shaft speed (tachometer) and VFD frequency; Inspect belt for glazing, cracks and correct tension / deflection; Check pulley alignment and groove wear; Replace belts as a matched set and re-tension after run-in
- 检查步骤： 对比电机转速、风机轴转速（转速表）与变频器频率; 检查皮带是否打滑发亮、开裂，张力是否合适; 检查皮带轮对中与轮槽磨损; 成组更换皮带，磨合后重新张紧
- Tools: Tachometer （转速表）; Belt tension gauge （皮带张力计）; Straight edge （直尺）
- Safety: Belt work only with fan isolated and locked out; rotating machinery guarding must be refitted.

A worn, glazed or under-tensioned belt slips on the pulleys, so fan speed and airflow fall while motor speed looks normal. Belt dust inside the casing and start-up squeal are tell-tale signs.

# Chapter 3 - Cooling Tower

## [MAN-3.1] Cooling Tower Fan High Vibration - Blade Imbalance

- Equipment: CT-01 (Cooling Tower)
- Symptoms / keywords: vibration high, fan imbalance, hub bolts, blade, 振动大, 叶片不平衡, 螺栓松动
- Likely cause: Cooling tower fan blade imbalance and loose hub bolts causing high vibration
- 可能原因： 冷却塔风机叶片不平衡、轮毂螺栓松动，导致振动过大
- Related IO: CT01_VIB, CT01_FAN_CURR, CT01_FAN_RUN
- Related alarms: ALM-012
- Checks: Trend CT01_VIB and confirm with a handheld vibration pen on the gearbox casing; After isolation, inspect blades for deposits, cracks and tip clearance; Torque-check hub and blade clamp bolts to specification; Clean blades evenly; arrange dynamic balancing if vibration remains above 4.5 mm/s
- 检查步骤： 查看 CT01_VIB 趋势，并用测振笔在齿轮箱外壳复测; 隔离后检查叶片积垢、裂纹与叶尖间隙; 按规范力矩复紧轮毂与叶片夹紧螺栓; 均匀清洗叶片；振动仍高于 4.5 mm/s 时安排动平衡
- Tools: Vibration pen （测振笔）; Torque wrench （扭力扳手）; Safety harness for tower access （安全带）
- Safety: Tower fan work is work at height plus rotating machinery: permit, harness and lockout required.

Scale deposits, a damaged blade or loose hub bolts unbalance the large-diameter tower fan. Vibration rises quickly and can crack the fan stack or destroy gearbox bearings if the fan keeps running.

## [MAN-3.2] Cooling Tower Basin Low Water Level - Stuck Make-Up Float Valve

- Equipment: CT-01 (Cooling Tower)
- Symptoms / keywords: basin level low, low water level, float valve, make-up water, 水位低, 浮球阀卡滞, 补水
- Likely cause: Cooling tower basin low water level due to a stuck make-up float valve
- 可能原因： 补水浮球阀卡滞，冷却塔水盘水位过低
- Related IO: CT01_BASIN_LVL, CT01_MAKEUP_VLV
- Related alarms: ALM-013
- Checks: Verify basin level visually against CT01_BASIN_LVL reading; Move the float arm by hand (if safe) and watch make-up flow response; Check make-up water supply pressure and strainer condition; Inspect float for waterlogging and valve seat for scale; replace as needed
- 检查步骤： 目视核对水盘实际水位与 CT01_BASIN_LVL 读数; 在安全前提下手动活动浮球臂，观察补水响应; 检查补水供水压力与过滤器状况; 检查浮球是否进水、阀座是否结垢，必要时更换
- Tools: Torch （手电）; Adjustable wrench （活动扳手）; Level sight glass cleaner （液位计清洁工具）
- Safety: Basin water may contain treatment chemicals and Legionella risk: gloves, no aerosol-generating cleaning.

Evaporation and drift constantly remove water; if the make-up float valve sticks shut (scale, debris or a waterlogged float) the basin level falls until condenser pumps cavitate or trip on low level.

## [MAN-3.3] Tower Fill Scaling - Poor Heat Rejection, Warm Condenser Water

- Equipment: CT-01 (Cooling Tower)
- Symptoms / keywords: fill scaling, heat rejection, condenser water temperature high, approach temperature, 填料结垢, 散热差, 冷凝水温度高
- Likely cause: Cooling tower fill scaling and fouling reducing heat rejection, raising condenser water temperature
- 可能原因： 冷却塔填料结垢堵塞，散热能力下降、冷凝水温度升高
- Related IO: CT01_CWS_T, CT01_CWR_T, CT01_FAN_CURR
- Related alarms: ALM-014
- Checks: Calculate approach temperature (CWS minus wet-bulb) and trend over the season; Inspect fill media for scale, algae and collapsed sections; Review water treatment records: conductivity, cycles of concentration, biocide dosing; Plan fill cleaning or replacement and a water treatment review with the chemical vendor
- 检查步骤： 计算逼近温度（出水温度减湿球温度）并看季节趋势; 检查填料结垢、藻类与塌陷情况; 复核水处理记录：电导率、浓缩倍数、杀菌剂投加; 计划填料清洗或更换，并与水处理供应商复核方案
- Tools: Wet-bulb thermometer （湿球温度计）; Conductivity meter （电导率仪）; Torch （手电）
- Safety: Chemical handling only by trained water-treatment personnel with PPE.

Hard-water scale and biological fouling coat the fill media, reducing air-water contact area. Approach temperature widens gradually over a season, forcing chillers to work harder and trip on high condenser pressure.

# Chapter 4 - VAV Terminal Units

## [MAN-4.1] VAV Damper Actuator Stuck - Zone Temperature Uncontrolled

- Equipment: VAV-3F-12 (VAV Damper / Terminal Box)
- Symptoms / keywords: damper actuator, damper does not move, linkage, zone temperature, 风阀执行器, 风阀不动, 连杆脱落, 区域温度失控
- Likely cause: VAV damper actuator stuck with disconnected linkage, so the damper does not modulate
- 可能原因： VAV 风阀执行器卡滞、连杆脱落，风阀无法调节
- Related IO: VAV12_DMP_CMD, VAV12_DMP_FB, VAV12_FLOW, VAV12_ZONE_T
- Related alarms: ALM-015
- Checks: Stroke the damper 0-100 percent from the BMS and watch command vs VAV12_DMP_FB; Inspect actuator coupling, shaft clamp and linkage for slip or disconnection; Measure actuator supply voltage and control signal at the terminals; Replace actuator if motor hums without movement; recalibrate stroke after fitting
- 检查步骤： 从 BMS 将风阀 0-100% 行程测试，对比命令与 VAV12_DMP_FB; 检查执行器联轴器、轴夹与连杆是否打滑或脱落; 测量执行器端子供电与控制信号; 电机嗡嗡响但不动则更换执行器，安装后重新校准行程
- Tools: Multimeter （万用表）; Hex key set （内六角扳手）; Step ladder （梯子）
- Safety: Ceiling void work: ladder safety, watch for other services above the ceiling.

VAV damper actuators fail by gear wear, motor burnout or a slipped shaft coupling. Command-feedback deviation with a stationary damper shaft points to the actuator/linkage rather than the controller.

## [MAN-4.2] VAV Airflow Sensor Flow Ring Blocked - False Low Airflow

- Equipment: VAV-3F-12 (VAV Damper / Terminal Box)
- Symptoms / keywords: airflow sensor, flow ring, false low airflow, airflow reading, 风量传感器, 风量环堵塞, 风量读数低
- Likely cause: VAV airflow sensor flow ring blocked by dust, causing false low airflow reading
- 可能原因： VAV 风量传感器风量环积尘堵塞，风量读数假性偏低
- Related IO: VAV12_FLOW, VAV12_DMP_CMD, VAV12_ZONE_T
- Related alarms: ALM-016
- Checks: Compare VAV12_FLOW with a balometer / hood reading at the diffuser; Inspect flow ring sensing holes and tubes for dust blockage; Blow out sensing tubes gently with clean dry air (sensor isolated); Re-zero the airflow sensor with damper closed per manufacturer procedure
- 检查步骤： 用风量罩在风口实测，与 VAV12_FLOW 对比; 检查风量环取压孔与取压管是否积尘堵塞; 隔离传感器后用洁净干燥空气轻吹取压管; 按厂家程序在风阀关闭时重新调零
- Tools: Balometer / flow hood （风量罩）; Manometer （微压计）; Canned dry air （压缩空气罐）
- Safety: Do not apply high-pressure air directly into the sensor diaphragm.

The averaging flow ring sensing holes clog with dust over years, so the differential pressure signal collapses and the controller thinks there is no airflow. It then drives the damper wide open, over-cooling the zone and wasting fan energy.

# Chapter 5 - Sensors and Transmitters

## [MAN-5.1] Temperature RTD Open Circuit - Out-of-Range Reading

- Equipment: AHU-01 (Temperature Sensor (AHU))
- Symptoms / keywords: RTD open circuit, out of range, -40, sensor failure, RTD 断路, 读数超量程, 传感器故障
- Likely cause: Temperature RTD open circuit causing out-of-range reading of -40 degrees
- 可能原因： 温度 RTD 断路，读数超出量程显示 -40 度
- Related IO: AHU01_DAT, PLC01_AI1_RAW
- Related alarms: ALM-017
- Checks: Measure RTD resistance at the panel terminals (isolated): expect ~109 ohm at 25 C for Pt100; Inspect sensor cable and terminals for breakage, corrosion or loose screws; Swap the channel with a known-good input to separate sensor vs card fault; Replace sensor/cable as found; verify reading plausibility after repair
- 检查步骤： 断电后在柜内端子测 RTD 电阻：Pt100 在 25 度约 109 欧姆; 检查传感器电缆与端子是否断裂、腐蚀或松动; 与正常通道互换，区分传感器还是卡件故障; 按检查结果更换传感器/电缆，修复后核对读数合理性
- Tools: Multimeter （万用表）; RTD resistance table （RTD 阻值表）; Terminal screwdriver （端子螺丝刀）
- Safety: Isolate the input circuit before resistance measurement; never ohm-test a live loop.

An open-circuited Pt100/Pt1000 RTD presents infinite resistance, which the input card interprets as the bottom of range (often -40 C). A sudden jump to a fixed extreme value is a wiring/sensor failure signature, not a real temperature change.

## [MAN-5.2] Pressure Transmitter Zero Drift - Offset Readings

- Equipment: CHWP-01 (Pressure Transmitter (Chilled Water))
- Symptoms / keywords: pressure transmitter, pressure transmitter drift, zero drift, offset reading, pressure reading inaccurate, 压力变送器漂移, 零点漂移, 读数偏移
- Likely cause: Chilled water pressure transmitter zero drift causing offset pressure readings
- 可能原因： 冷水压力变送器零点漂移，压力读数整体偏移
- Related IO: CHWP01_DISCH_P, CHWP01_SUCT_P
- Related alarms: ALM-018
- Checks: Compare transmitter reading with a calibrated test gauge on the same tapping; Vent the transmitter to atmosphere (isolated) and record zero reading; Perform zero trim per manufacturer procedure; check span at a known pressure; Replace transmitter if drift recurs within weeks (diaphragm damage suspected)
- 检查步骤： 在同一取压口用校准压力表与变送器读数对比; 隔离后将变送器通大气，记录零点读数; 按厂家程序做零点校准，并在已知压力下核对量程; 若数周内再次漂移则更换变送器（疑膜片损坏）
- Tools: Calibrated pressure gauge （校准压力表）; HART / loop calibrator （回路校验仪）; Multimeter （万用表）
- Safety: Pressure tapping work: isolate and bleed pressure before loosening any fitting.

Pressure transmitters drift at zero over time, especially after over-pressure events. A non-zero reading at atmospheric pressure, or a constant offset against a test gauge across the range, confirms zero drift rather than a real hydraulic change.

## [MAN-5.3] Flow Switch Paddle Stuck - False No-Flow Alarm

- Equipment: CHWP-01 (Flow Switch (Chilled Water))
- Symptoms / keywords: flow switch, no flow alarm, paddle stuck, flow not proven, 流量开关, 无流量报警, 挡板卡滞
- Likely cause: Chilled water flow switch paddle stuck, reporting no flow while the pump is running
- 可能原因： 冷水流量开关挡板卡滞，水泵运行中误报无流量
- Related IO: CHWP01_FLOW_SW, CHWP01_DISCH_P, CHWP01_CURR
- Related alarms: ALM-019
- Checks: Confirm real flow via pump pressures, current and a sight glass / ultrasonic meter if available; Inspect paddle movement and switch contact continuity during flow (isolated test); Check paddle length is correct for pipe size and not fouling the pipe wall; Clean or replace the flow switch; function-test the interlock afterwards with the operator
- 检查步骤： 通过泵压力、电流及观察镜/超声波流量计确认实际有流量; 检查挡板活动情况与开关触点通断; 确认挡板长度与管径匹配、未刮碰管壁; 清洗或更换流量开关，之后与操作员共同测试联锁功能
- Tools: Multimeter （万用表）; Ultrasonic flow meter （超声波流量计）; Pipe wrench （管钳）
- Safety: Flow interlocks protect chillers from freezing; never leave a jumper in place after testing.

Paddle-type flow switches stick from scale, debris or a bent paddle, so the contact never closes even with healthy flow. Normal pump current and pressures with a persistent no-flow alarm point at the switch, not the hydraulics.

# Chapter 6 - VFD and Motor Starter

## [MAN-6.1] VFD Overcurrent Trip During Acceleration - Ramp Too Short

- Equipment: VFD-AHU-01 (VFD (AHU Supply Fan))
- Symptoms / keywords: VFD overcurrent, overcurrent trip, acceleration, ramp time, 变频器过流, 加速跳闸, 加速时间
- Likely cause: VFD overcurrent trip during acceleration due to ramp time too short for the fan inertia
- 可能原因： 变频器加速时间过短、风机惯量大，启动加速时过流跳闸
- Related IO: VFD01_CURR, VFD01_FREQ, AHU01_SF_FAULT
- Related alarms: ALM-020
- Checks: Record VFD fault history, trip current and frequency at trip; Review acceleration ramp time and current limit parameters against commissioning record; Check fan rotates freely by hand (isolated) - rule out mechanical seizure; Lengthen ramp in steps with the controls engineer and retest starts
- 检查步骤： 记录变频器故障历史、跳闸电流与频率; 核对加速时间与电流限幅参数是否与调试记录一致; 隔离后手动盘风机，排除机械卡死; 与控制工程师逐步延长加速时间并复测启动
- Tools: VFD keypad / parameter list （变频器面板与参数表）; Clamp meter （钳形电流表）
- Safety: Parameter changes only by authorised personnel; record original values before changing.

A large fan has high inertia; if the acceleration ramp is too short the drive demands excessive torque current and trips on overcurrent. Lengthening the ramp and checking current limit settings usually resolves start-up OC trips.

## [MAN-6.2] VFD DC Bus Undervoltage Trip - Mains Voltage Dip

- Equipment: VFD-AHU-01 (VFD (AHU Supply Fan))
- Symptoms / keywords: DC bus undervoltage, undervoltage trip, voltage dip, power dip, 直流母线欠压, 电压暂降, 欠压跳闸
- Likely cause: VFD DC bus undervoltage trip caused by a mains voltage dip
- 可能原因： 电网电压暂降导致变频器直流母线欠压跳闸
- Related IO: VFD01_DCBUS, AHU01_SF_FAULT
- Related alarms: ALM-021
- Checks: Correlate trip timestamp with power quality / UPS event logs and other drive faults; Check VFD01_DCBUS trend around the event; Verify drive auto-restart / flying restart settings suit the application; Report recurring dips to the utility / building electrical team with timestamps
- 检查步骤： 将跳闸时间与电能质量/UPS 事件记录及其他变频器故障对照; 查看事件前后 VFD01_DCBUS 趋势; 确认变频器自动重启/飞车启动设置是否适合该应用; 将反复电压暂降的时间戳报告给供电/电气团队
- Tools: Power quality event log （电能质量事件记录）; VFD fault history （变频器故障历史）
- Safety: Do not open a VFD immediately after trip: DC bus capacitors hold lethal charge for minutes.

Short mains voltage dips discharge the DC bus capacitors and the drive trips on undervoltage to protect itself. Simultaneous faults on several drives plus a logged dip on the power quality meter confirm an external supply event, not a drive failure.

## [MAN-6.3] VFD Heatsink Overtemperature - Internal Cooling Fan Failure

- Equipment: VFD-AHU-01 (VFD (AHU Supply Fan))
- Symptoms / keywords: heatsink overtemperature, drive overheating, cooling fan failed, ventilation blocked, 散热器过温, 变频器过热, 冷却风扇故障
- Likely cause: VFD heatsink overtemperature due to failed internal cooling fan and blocked ventilation
- 可能原因： 变频器内部冷却风扇失效、通风堵塞，导致散热器过温
- Related IO: VFD01_HS_T, VFD01_CURR
- Related alarms: ALM-022
- Checks: Trend VFD01_HS_T against load current and cabinet temperature; Listen/feel for internal cooling fan operation; check fan fault indication; Inspect and clean cabinet door filters and heatsink fins (isolated, ESD precautions); Replace failed fan module; verify temperature stabilises below 75 C at full load
- 检查步骤： 将 VFD01_HS_T 与负载电流、柜内温度趋势对比; 听/感受内部冷却风扇是否运转，查看风扇故障指示; 隔离后清理柜门滤网与散热器翅片（注意静电防护）; 更换失效风扇模块，确认满载温度稳定在 75 度以下
- Tools: Infrared thermometer （红外测温仪）; Vacuum / soft brush （吸尘器与软毛刷）; ESD wrist strap （防静电手环）
- Safety: Wait for DC bus discharge time on the warning label before opening the drive.

VFD losses are removed by internal fans and cabinet ventilation. A failed fan or clogged cabinet filters raise heatsink temperature until the drive derates or trips, typically after sustained running rather than at start.

## [MAN-6.4] Starter Contactor Chattering - Low Control Voltage

- Equipment: MCC-01 (Motor Starter / MCC)
- Symptoms / keywords: contactor chattering, chattering noise, low control voltage, contactor buzzing, 接触器抖动, 控制电压低, 接触器异响
- Likely cause: Motor starter contactor chattering due to low control voltage from a degraded control transformer
- 可能原因： 控制变压器性能下降、控制电压过低，导致接触器抖动吸合不稳
- Related IO: MCC01_CTRL_V, MCC01_CONTACTOR
- Related alarms: ALM-023
- Checks: Measure control voltage at the coil during operation (MCC01_CTRL_V trend) - qualified electrician; Check control transformer loading, taps and secondary fuse condition; Inspect contactor main contacts for erosion/pitting from chattering; Replace degraded transformer or contactor as found; verify coil voltage 22-25 VAC
- 检查步骤： 由合格电工测量运行中线圈控制电压（参考 MCC01_CTRL_V 趋势）; 检查控制变压器负载、抽头与二次侧熔断器; 检查接触器主触点是否因抖动烧蚀; 更换老化变压器或接触器，确认线圈电压 22-25 VAC
- Tools: Multimeter （万用表）; Insulated tools （绝缘工具）; Contact inspection light （检查灯）
- Safety: Chattering contactors arc internally: isolate before inspection, treat as electrical fault.

A contactor coil needs near-rated voltage to seal in firmly. A degraded control transformer, overloaded control circuit or high-resistance connection drops coil voltage, causing chatter that rapidly erodes the main contacts and can weld or burn them.

# Chapter 7 - PLC I/O and Communications

## [MAN-7.1] PLC Analog Input Channel Failure - Frozen Value

- Equipment: PLC-01 (PLC I/O Module)
- Symptoms / keywords: analog input channel, frozen value, value not changing, input module failure, 模拟量通道故障, 数值冻结, 输入模块故障
- Likely cause: PLC analog input module channel failure causing a frozen sensor value
- 可能原因： PLC 模拟量输入模块通道故障，传感器数值冻结不变
- Related IO: PLC01_AI1_RAW, PLC01_PS_V
- Related alarms: ALM-024
- Checks: Inject a known 4-20 mA signal with a loop calibrator and watch raw counts; Swap the field pair to a spare channel and see whether the fault follows wire or channel; Check channel configuration: range, filtering and scaling in the PLC program (read-only review); Replace the analog input module if the channel is confirmed dead; re-verify all channels
- 检查步骤： 用回路校验仪注入已知 4-20 mA 信号，观察原始计数; 将现场线换到备用通道，看故障跟随线路还是通道; 只读核对通道配置：量程、滤波与标定; 确认通道损坏则更换模拟量模块，并复测全部通道
- Tools: Loop calibrator （回路校验仪）; Multimeter （万用表）; Spare AI module （备用模拟量模块）
- Safety: Module replacement on a live rack only if hot-swap rated and authorised; otherwise plan shutdown.

A single frozen channel with healthy neighbours usually means the input channel electronics or its configuration (filtering/scaling) have failed, rather than the field sensor. Swapping field wiring to a spare channel separates field device from module fault.

## [MAN-7.2] Modbus Communication Timeout Between PLC and VFD

- Equipment: PLC-01 (PLC Communications)
- Symptoms / keywords: Modbus timeout, communication timeout, RS-485, comms lost, Modbus 通信超时, 通信中断, 485 端子松动
- Likely cause: Modbus communication timeout between PLC and VFD due to a loose RS-485 terminal
- 可能原因： RS-485 端子松动，PLC 与变频器之间 Modbus 通信超时
- Related IO: PLC01_COMMS_OK, VFD01_FREQ, VFD01_CURR
- Related alarms: ALM-025
- Checks: Check PLC01_COMMS_OK history: continuous loss vs intermittent dropouts; Inspect RS-485 terminals at both ends for looseness, strand whiskers and polarity; Verify baud rate, parity, slave address and termination resistors match the design; Measure A-B differential voltage / use a Modbus tester to poll the drive directly
- 检查步骤： 查看 PLC01_COMMS_OK 历史：持续中断还是间歇掉线; 检查两端 RS-485 端子是否松动、极性是否正确; 核对波特率、校验位、从站地址与终端电阻; 测 A-B 差分电压，或用 Modbus 测试工具直接轮询变频器
- Tools: Modbus tester / laptop with RS-485 adapter （Modbus 测试工具）; Multimeter （万用表）; Terminal screwdriver （端子螺丝刀）
- Safety: Communication loss must fail safe: confirm the drive's comms-loss action is set to stop or safe speed.

RS-485 links fail intermittently from loose terminals, damaged twisted pair, missing termination or wrong baud/parity after a device swap. Touch-sensitive dropouts strongly suggest a loose terminal or broken conductor at the connector.

## [MAN-7.3] PLC Digital Input Chattering - Loose Terminal and Oxidized Contact

- Equipment: PLC-01 (PLC I/O Module)
- Symptoms / keywords: digital input chattering, input flickering, loose terminal, oxidized contact, 数字量输入抖动, 信号闪烁, 端子松动
- Likely cause: PLC digital input chattering from a loose terminal and oxidized contact
- 可能原因： 端子松动、触点氧化，导致 PLC 数字量输入抖动
- Related IO: CHWP01_RUN, PLC01_PS_V, MCC01_CONTACTOR
- Related alarms: ALM-026
- Checks: Count input transitions in the event log and correlate with vibration or temperature; Measure voltage at the PLC input terminal during operation (qualified person); Re-terminate the wire: cut back oxidized copper, fit ferrule, torque to spec; Clean or replace the field contact if its resistance is unstable
- 检查步骤： 统计事件日志中输入跳变次数，与振动/温度关联; 由合格人员测量运行中 PLC 输入端子电压; 重新端接导线：剪除氧化铜、压接线鼻、按力矩紧固; 现场触点电阻不稳则清洗或更换
- Tools: Multimeter （万用表）; Ferrule crimper （压线钳）; Terminal screwdriver （端子螺丝刀）
- Safety: Re-termination with the circuit isolated; label wires before removal.

High-resistance connections from loose screws or oxidized contacts make a 24 VDC input hover near its threshold, producing rapid false transitions. Event-log transition counts expose chattering that a single glance at the HMI misses.
