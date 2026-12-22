import assert from 'node:assert/strict'
import { it } from 'node:test'
import type { Task } from './api'
import { hourRange, placeTasks, snapLength, snapStart, toMinutes, toTime } from './timeline'

let id = 0
const task = (plan_time: string | null, estimate_minutes: number | null = 60) =>
  ({ id: ++id, plan_time, estimate_minutes }) as Task
const place = (...tasks: Task[]) => placeTasks(tasks).map((p) => [p.start / 60, p.end / 60, p.lane, p.lanes])

it('converts times', () => {
  assert.equal(toMinutes('09:05'), 545)
  assert.equal(toTime(545), '09:05')
  assert.equal(toTime(0), '00:00')
})

it('places tasks in time order and leaves out those without a time', () => {
  assert.deepEqual(place(task('14:00'), task(null), task('09:00')), [
    [9, 10, 0, 1],
    [14, 15, 0, 1],
  ])
})

it('gives tasks without an estimate half an hour, and ends at midnight', () => {
  assert.deepEqual(place(task('09:00', null), task('23:30', 120)), [
    [9, 9.5, 0, 1],
    [23.5, 24, 0, 1],
  ])
  assert.equal(placeTasks([task('09:00', 5)])[0].end, 9 * 60 + 25)
})

it('puts overlapping tasks side by side', () => {
  assert.deepEqual(place(task('09:00', 120), task('09:30'), task('11:00')), [
    [9, 11, 0, 2],
    [9.5, 10.5, 1, 2],
    [11, 12, 0, 1], // starts as the first ends: alone
  ])
})

it('reuses a free lane within a group', () => {
  assert.deepEqual(place(task('09:00', 180), task('09:00'), task('10:00')), [
    [9, 12, 0, 2],
    [9, 10, 1, 2],
    [10, 11, 1, 2],
  ])
})

it('shows the working day, stretched where needed', () => {
  assert.deepEqual(hourRange([], null), [8, 19])
  assert.deepEqual(hourRange(placeTasks([task('06:45'), task('20:30')]), null), [6, 22])
  assert.deepEqual(hourRange([], 23 * 60 + 59), [8, 24])
  assert.deepEqual(hourRange([], 5), [0, 19])
})

it('snaps to quarters within the hours shown', () => {
  assert.equal(snapStart(547, 480, 1140), 540)
  assert.equal(snapStart(549, 480, 1140), 555)
  assert.equal(snapStart(100, 480, 1140), 480)
  assert.equal(snapStart(2000, 480, 1140), 1125)
})

it('keeps a length of at least a step and before midnight', () => {
  assert.equal(snapLength(540, 598), 60)
  assert.equal(snapLength(540, 500), 15)
  assert.equal(snapLength(1380, 1600), 60)
  assert.equal(snapLength(1435, 1500), 15)
})
