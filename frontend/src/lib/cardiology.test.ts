import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyBloodPressure,
  createEmptyCardiologyExam,
  createNormalCardiologyExam,
  hasCardiologyExamData,
  normalizeCardiologyExamForSave,
} from './cardiology.ts';

test('classifyBloodPressure classifies adult ESC/VNHA grades accurately', () => {
  assert.equal(classifyBloodPressure(115, 75, 45)?.grade, 'OPTIMAL');
  assert.equal(classifyBloodPressure(125, 82, 45)?.grade, 'NORMAL');
  assert.equal(classifyBloodPressure(135, 86, 45)?.grade, 'HIGH_NORMAL');
  assert.equal(classifyBloodPressure(148, 88, 45)?.grade, 'GRADE_1');
  assert.equal(classifyBloodPressure(165, 95, 45)?.grade, 'GRADE_2');
  assert.equal(classifyBloodPressure(185, 102, 45)?.grade, 'GRADE_3');
  assert.equal(classifyBloodPressure(185, 102, 45)?.isCritical, true);
});

test('classifyBloodPressure flags hypotension as critical rose instead of optimal', () => {
  const lowBoth = classifyBloodPressure(85, 55, 50);
  assert.equal(lowBoth?.grade, 'HYPOTENSION');
  assert.equal(lowBoth?.tone, 'rose');
  assert.equal(lowBoth?.isCritical, true);

  const lowDia = classifyBloodPressure(110, 55, 50);
  assert.equal(lowDia?.grade, 'HYPOTENSION');
  assert.equal(lowDia?.tone, 'rose');
});

test('classifyBloodPressure prioritizes isolated systolic HTN over low diastolic', () => {
  const elderlyIsh = classifyBloodPressure(160, 55, 72);
  assert.equal(elderlyIsh?.grade, 'GRADE_2');
  assert.equal(elderlyIsh?.tone, 'orange');
});

test('classifyBloodPressure suppresses adult grading for pediatric patients (< 16 years)', () => {
  assert.equal(classifyBloodPressure(95, 60, 5), null);
  assert.equal(classifyBloodPressure(115, 75, 15), null);
  assert.equal(classifyBloodPressure(115, 75, 16)?.grade, 'OPTIMAL');
});

test('cardiology exam helpers normalize empty vs normal presets cleanly', () => {
  const empty = createEmptyCardiologyExam();
  assert.equal(hasCardiologyExamData(empty), false);
  assert.equal(normalizeCardiologyExamForSave(empty), null);

  const normal = createNormalCardiologyExam({ ...empty, riskFactors: ['hypertension'] });
  assert.equal(normal.rhythm, 'REGULAR');
  assert.equal(normal.edema, 'NONE');
  assert.deepEqual(normal.riskFactors, ['hypertension']);
  assert.equal(hasCardiologyExamData(normal), true);
  assert.ok(normalizeCardiologyExamForSave(normal));
});
