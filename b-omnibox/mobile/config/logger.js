import dotenv from 'dotenv';
import winston from 'winston';
import 'winston-daily-rotate-file';
import mkdirp from 'mkdirp';

dotenv.config();
let transport;
// if (process.env.NODE_ENV === 'debug' || process.env.NODE_ENV === 'test') {
// 	transport = new winston.transports.Console();
// } else {
// 	mkdirp.sync('./log/' + process.env.NODE_ENV);
// 	transport = new winston.transports.DailyRotateFile({
// 		filename: './log/' + process.env.NODE_ENV + '/winston',
// 		datePattern: 'dd-MM-yyyy.',
// 		prepend: true,
// 		level: 'info',
// 		handleExceptions: true,
// 		colorize: true,
// 		prettyPrint: true,
// 		timestamp: true
// 	});
// }
transport = new winston.transports.Console();
const logger = new winston.Logger({
	transports: [transport]
});
logger.stream = {
	write: (message) => {
		logger.info(message);
	}
};

export default logger;