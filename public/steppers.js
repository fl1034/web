for (const field of document.querySelectorAll('.stepper')) {
  const input = field.querySelector('input');
  const buttons = field.querySelectorAll('button');
  function update() {
    buttons[0].disabled = input.valueAsNumber <= Number(input.min);
    buttons[1].disabled = input.valueAsNumber >= Number(input.max);
  }
  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener('click', () => {
      if (button.dataset.step === '1') input.stepUp();
      else input.stepDown();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  input.addEventListener('input', update);
  update();
}
