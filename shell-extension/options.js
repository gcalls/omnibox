


// Load the saved options when the options page is opened

window.addEventListener('load', function() {
    chrome.storage.sync.get(['selectedOption'], function(result) {

      console.log('Options loaded', result);
      
      // default to left
      var value = result.selectedOption || 'left';
      updateText(value);
      let element = document.getElementById('option-' + value);
      if(element) {
        element.checked = true;
        console.log('checked', element);
      }


    });
  });
  
  // Save the options when the Save button is clicked
  document.getElementById('save-button')?.addEventListener('click', function() {
    var value = document.querySelector('input[name="options"]:checked').value;
    console.log('Saving options', value);
    chrome.storage.sync.set({ selectedOption: value }, function() {
      console.log('Options saved');
      updateText(value);

    });
  });



// Update the text to HTML based on the selected option
function updateText(value) {
    var textContainer = document?.getElementById('text-option');
    if(!textContainer) return;
    if (value === 'left') {
      textContainer.innerHTML = 'Option <b>Left</b> is selected';
    } else if (value === 'right') {
        textContainer.innerHTML = 'Option <b>Right</b> is selected';
    } else {
      textContainer.innerHTML = '';
    }

  }