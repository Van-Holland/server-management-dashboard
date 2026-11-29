/** Names and constants for the Heating and energy page (added 2026-11-21). */

export const HEATING = {
  climate: "climate.wgw_ot_on_off",
  awayMode: "input_select.verwarming_weg_modus",
  awayUntil: "input_datetime.verwarming_terug",
  scheduleSetpoint: "sensor.wgw_ot_on_off_current_schedule_setpoint",
  nextSetpoint: "sensor.wgw_ot_on_off_next_setpoint",
  nextSetpointTime: "sensor.wgw_ot_on_off_next_setpoint_time",
} as const

/**
 * The Remeha app's program, same every day (set by Matthijs 2026-11-21): 02:00 -> 16, 07:00 -> 20, 17:00 -> 16, 22:00 -> 16 (changed 2026-11-22: the floor overshoots the target by 1 to 1.5 degrees, so aim lower and later).
 * Drawn on the day bar. If the program in the app changes, change it here too; Home Assistant cannot read it.
 */
export const SCHEDULE_START_TARGET = 16
export const SCHEDULE_POINTS: { at: number; target: number }[] = [
  { at: 2 * 60, target: 16 }, // added 2026-11-26: a switch cancels a hand-set number before the early warm-up is due
  { at: 7 * 60, target: 20 },
  { at: 17 * 60, target: 16 },
  { at: 22 * 60, target: 16 },
]

export const TEMP_MIN = 10
export const TEMP_MAX = 25
export const TEMP_STEP = 0.5
