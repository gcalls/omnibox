function validateNexmo() {
	let isValid = true;
	$('#nexmo-add-form input').each(function () {
		let value = $(this).val().trim();
		if (!value) {
			isValid = false;
			return;
		}
	});
	return isValid;
};

$('#nexmo-add-form input').on('keyup', (e) => {
	if (e.which === 13) { $('#nexmo-add-btn').trigger('click'); }
});

$('#nexmo-add-btn').on('click', () => {
	let data = {};
	if (!validateNexmo()) { return $('.error').text('Required field(s) missing'); }
	$('.error').text('');
	data = {
		idCallcenter: $('#nexmo-add-idcallcenter').val().trim(),
		apikey: $('#nexmo-add-apikey').val().trim(),
		apisecret: $('#nexmo-add-apisecret').val().trim(),
		brand: $('#nexmo-add-brand').val().trim(),
		description: $('#nexmo-add-description').val().trim()
	};
	$.ajax({
		url: '/nexmo',
		method: 'POST',
		data: data,
		success: (response) => {
			return !response.success ? $('#nexmo-add-form .error').html(response.error) : window.location.href = '/';
		},
		error: (error) => {
			$('#nexmo-add-form .error').html(error.responseJSON);
		}
	});
});

$('#nexmo-table tbody tr td .view-btn').on('click', function () {
	let id = $(this).closest('tr').attr('id');
	$.ajax({
		url: '/nexmo/' + id,
		method: 'GET',
		success: (response) => {
			let list = response.success ? response.result : [];
			let element = $('#nexmo-view .list-group');
			$(element).html('');
			list.forEach((item) => {
				let itemElement = $('<li class="list-group-item">' + item.email + '</li>');
				$(element).append(itemElement);
			});
			$('#nexmo-view').modal('show');
		}
	});
});

$('#nexmo-table tbody tr td .update-btn').on('click', function () {
	let id = $(this).closest('tr').attr('id');
	let idCallcenter = $(this).closest('tr').find('td:nth-child(1)').text().trim();
	let apikey = $(this).closest('tr').find('td:nth-child(2)').text().trim();
	let apisecret = $(this).closest('tr').find('td:nth-child(3)').text().trim();
	let brand = $(this).closest('tr').find('td:nth-child(4)').text().trim();
	let description = $(this).closest('tr').find('td:nth-child(5)').text().trim();
	$('#nexmo-update-id').val(id);
	$('#nexmo-update-idcallcenter').val(idCallcenter);
	$('#nexmo-update-apikey').val(apikey);
	$('#nexmo-update-apisecret').val(apisecret);
	$('#nexmo-update-brand').val(brand);
	$('#nexmo-update-description').val(description);
	$('#nexmo-update').modal('show');
});

$('#nexmo-update-btn').on('click', () => {
	let id = $('#nexmo-update-id').val();
	let apikey = $('#nexmo-update-apikey').val();
	let apisecret = $('#nexmo-update-apisecret').val();
	let brand = $('#nexmo-update-brand').val();
	let description = $('#nexmo-update-description').val();
	$.ajax({
		url: '/nexmo/' + id,
		method: 'PUT',
		data: { apikey: apikey, apisecret: apisecret, brand: brand, description: description },
		success: (response) => {
			return !response.success ? $('#nexmo-update-form .error').html(response.error) : window.location.href = '/';
		},
		error: (error) => {
			$('#nexmo-update-form .error').html(error.responseJSON);
		}
	});
});

$('#nexmo-table tbody tr td .delete-btn').on('click', function () {
	let id = $(this).closest('tr').attr('id');
	$('#nexmo-delete-id').val(id);
	$('#nexmo-delete').modal('show');
});

$('#nexmo-delete-btn').on('click', () => {
	let id = $('#nexmo-delete-id').val();
	$.ajax({
		url: '/nexmo/' + id,
		method: 'DELETE',
		success: (response) => {
			window.location.href = '/';
		}
	});
});
