module.exports.withHubspot = (req, res, next) => {
	const hubspot = req.session.user.hubspot;
	if (!hubspot || (!hubspot.hapikey && !hubspot.access_token)) {
		return res.status(401).json({ success: false, error: { message: 'Not integrated with HubSpot' } });
	}
	return next();
};

module.exports.withSapo = (req, res, next) => {
	const sapo = req.session.user.sapo;
	if (!sapo || !(sapo.tenant && sapo.token)) {
		return res.status(401).json({ success: false, error: { message: 'Not integrated with Sapo' } });
	}
	return next();
};

module.exports.withVietguy = (req, res, next) => {
	const vietguy = req.session.user.vietguy;
	if (!vietguy || !vietguy.account || !vietguy.password || !vietguy.brand) {
		return res.status(401).json({ success: false, error: { message: 'Not integrated with Vietguy' } });
	}
	return next();
};

module.exports.withMio = (req, res, next) => {
	const mio = req.session.user.mio;
	if (!mio || !(mio.client_id && mio.secure_secret)) {
		return res.status(401).json({ success: false, error: { message: 'Not integrated with Mio' } });
	}
	return next();
};

module.exports.withFpt = (req, res, next) => {
	const fpt = req.session.user.fpt;
	if (!fpt) {
		return res.status(401).json({ success: false, error: { message: 'Not integrated with FPT' } });
	}
	return next();
};
