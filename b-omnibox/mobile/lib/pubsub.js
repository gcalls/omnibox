import access from "./access";

module.exports = (publisher, subscriber, io) => {
	const handler = {
		agentUpdated: async (message) => {
			const { idCallcenter, idUser } = message;
			let user_data = await publisher.getAsync(`user-${idUser}`);
			if (!user_data) {
				return;
			}
			user_data = JSON.parse(user_data);
			const agentResponse = await access
				.request({
					url: `/callcenter/${idCallcenter}/agent/${idUser}`,
					method: "GET",
				})
				.then((response) => response.data);
			user_data = Object.assign(user_data, {
				role: agentResponse.result.role,
				idSip: agentResponse.result.idSip,
				accessPermission: agentResponse.result.accessPermission,
			});
			if (!user_data.idSip) {
				user_data.sip = null;
			} else {
				const sipResponse = await access
					.request({
						url: `/callcenter/${idCallcenter}/sipaccount/${user_data.idSip}`,
						method: "GET",
					})
					.then((response) => response.data);
				user_data.sip = sipResponse.result;
			}
			return await publisher.setAsync(
				`user-${idUser}`,
				JSON.stringify(user_data),
			);
		},
		hubspotUpdated: async (message) => {
			const hubspot = message;
			const idCallcenter = hubspot.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			callcenter_data.hubspot = hubspot;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		hubspotDeleted: async (message) => {
			const hubspot = message;
			const idCallcenter = hubspot.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			delete callcenter_data.hubspot;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		vietguyUpdated: async (message) => {
			const vietguy = message;
			const idCallcenter = vietguy.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			callcenter_data.vietguy = vietguy;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		vietguyDeleted: async (message) => {
			const vietguy = message;
			const idCallcenter = vietguy.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			delete callcenter_data.vietguy;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		integratorChanged: async (message) => {
			const idCallcenter = message.idCallcenter;
			const integratorResponse = await access
				.request({
					url: `/callcenter/${idCallcenter}/integrator`,
					method: "GET",
				})
				.then((response) => response.data);
			const array = integratorResponse.success ? integratorResponse.result : [];
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			callcenter_data.integrator = Object.assign({});
			array.map(
				(integrator) =>
					(callcenter_data.integrator[integrator.host] = integrator),
			);

			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		integratorDeleted: async (message) => {
			const integrator = message;
			const idCallcenter = integrator.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			delete callcenter_data.integrator;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		sapoUpdated: async (message) => {
			const sapo = message;
			const idCallcenter = sapo.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			callcenter_data.sapo = sapo;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		sapoDeleted: async (message) => {
			const sapo = message;
			const idCallcenter = sapo.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			delete callcenter_data.sapo;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		fptUpdated: async (message) => {
			const fpt = message;
			const idCallcenter = fpt.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			callcenter_data.fpt = fpt;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
		fptDeleted: async (message) => {
			const fpt = message;
			const idCallcenter = fpt.idCallcenter;
			let callcenter_data = await publisher.getAsync(
				`mobile-callcenter-${idCallcenter}`,
			);
			if (!callcenter_data) {
				return;
			}
			callcenter_data = JSON.parse(callcenter_data);
			delete callcenter_data.fpt;
			return await publisher.setAsync(
				`mobile-callcenter-${idCallcenter}`,
				JSON.stringify(callcenter_data),
			);
		},
	};

	io.sockets.on("connection", (socket) => {
		socket.on("room", async (message) => {
			console.log("socket connect", socket.id);
			const { idUser, idCallcenter, email, device } = message;
			// console.log(`User ${idUser} joins ${idCallcenter}`);
			socket.join(idCallcenter);
			await publisher.setAsync(
				socket.id,
				JSON.stringify({ idCallcenter, idUser, device }),
			);
			publisher.publish(
				"socketConnected",
				JSON.stringify({
					idCallcenter,
					idUser,
					email,
					idSocket: socket.id,
					device: device,
				}),
			);
		});

		socket.on("disconnect", async () => {
			console.log("socket disconnect", socket.id);
			let data = await publisher.getAsync(socket.id);
			data = JSON.parse(data);
			if (!data) return; //check data socket null
			const { idCallcenter, idUser, device } = data;
			await publisher.delAsync(socket.id);
			publisher.publish(
				"socketDisconnected",
				JSON.stringify({
					idCallcenter,
					idUser,
					idSocket: socket.id,
					device: device,
				}),
			);
		});

		socket.on("user-calling", async (message) => {
			const { idCallcenter, idUser, calling, direction, phone } = message;
			let data = await publisher.getAsync(`mobile-callcenter-${idCallcenter}`);
			data = JSON.parse(data);
			// console.log(`User ${idUser} in ${idCallcenter}: calling ${calling}, ${direction} ${phone}`);
			publisher.publish("callingToggled", JSON.stringify(message));
		});

		socket.on("changeCallbox", async (message) => {
			socket.to(message.tabId).emit("changeCallbox", message);
			// console.log('abc',socket.id,message)
			// io.to(`${socket.id}`).emit('abc', 'I just met you');
		});

		socket.on("session", async (message) => {
			socket.to(message.tabId).emit("session", message);
		});

		socket.on("getInfo", async (message) => {
			socket.to(message.tabId).emit("getInfo", message);
		});

		socket.on("clickToCall", async (message) => {
			socket.to(message.tabId).emit("clickToCall", message);
		});

		socket.on("showSMS", async (message) => {
			socket.to(message.tabId).emit("showSMS", message);
		});

		socket.on("extensionTabRoom", async (message) => {
			const { tabId } = message;
			console.log("socket connect", socket.id, tabId);
			socket.join(tabId);
			//console.log(io.sockets.adapter.rooms);
		});

		socket.on("getCurrentUser", async (message) => {
			socket.to(message.tabId).emit("getCurrentUser", message);
		});
	});

	subscriber.on("pmessage", (pattern, channel, message) => {
		try {
			const msg = JSON.parse(message);
			const idCallcenter = msg.idCallcenter;
			if (handler[channel]) {
				handler[channel](msg);
			}
			return channel === "callcenterStatusUpdated"
				? io.to(idCallcenter).emit("agent-updated", msg.data)
				: io.to(idCallcenter).emit("message", { type: channel, message: msg });
		} catch (err) {
			console.error("REDIS JSON ERROR");
			console.error("channel:", channel);
			console.error("message:", JSON.stringify(message));
			console.error(err);
		}
	});
	subscriber.psubscribe("*");
};
