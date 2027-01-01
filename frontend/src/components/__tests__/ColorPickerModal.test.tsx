import {render, screen, fireEvent} from '@testing-library/react';
import {ColorPickerModal} from '../ColorPickerModal';

test('recognizes occupied colors regardless of case and offers an exit',()=>{
 const choose=jest.fn(),exit=jest.fn();
 render(<ColorPickerModal open takenColors={['#2b7a9b']} selectedColor="#22c55e" onSelectColor={choose} onClose={exit}/>);
 const taken=screen.getByRole('button',{name:'Ocean Blue'}) as HTMLButtonElement;
 expect(taken.disabled).toBe(true);fireEvent.click(taken);expect(choose).not.toHaveBeenCalled();
 expect(screen.getByRole('button',{name:'Forest Green'}).getAttribute('aria-pressed')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'Back to lobby'}));expect(exit).toHaveBeenCalledTimes(1);
});
