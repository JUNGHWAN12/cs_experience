import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { Activity, Options, Bars } from '../../src/labs/explore/Activity';

it('lets the student change a measured value and read the unit and selection', () => {
  function Sample() {
    const [value, setValue] = useState(0);
    return (
      <Activity
        controls={<Options label="수량" value={value} choices={[{ value: 0, label: '없음' }, { value: 3, label: '셋' }]} onChange={setValue} />}
        result={`동전 ${value}개`}
      >
        <Bars items={[{ label: '저금통', value }]} unit="개" />
      </Activity>
    );
  }
  render(<Sample />);
  const button = within(screen.getByRole('group', {name: '수량'})).getByRole('button', {name: '셋'});
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status')).toHaveTextContent('동전 3개');
  expect(screen.getByText('3개')).toBeVisible();
  expect(screen.getByLabelText('첫 실험 관찰 결과')).toHaveTextContent('처음동전 0개지금동전 3개');
  fireEvent.click(screen.getByRole('button', { name: '없음' }));
  expect(screen.queryByText('처음')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('동전 0개');
});
