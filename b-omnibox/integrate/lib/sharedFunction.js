function checkStatus(reason, direction) {
    let status;
    switch (reason.toLowerCase()) {
        case 'not found':
            status = 'wrong-number';
            break;
        case 'unavailable':
            status = 'no-answer';
            break;
        case 'busy':
            status = 'busy';
            break;
        case 'canceled':
            if (direction === 'incoming') status = 'missed';
            else status = 'canceled';
            break;
        case 'rejected':
            status = 'rejected';
            break;
        default:
            status = 'canceled';
    }
    return status;
}

function calcTime(date, offset) {
    let d = new Date(date);

    let utc = d.getTime() + d.getTimezoneOffset() * 60000;

    let nd = new Date(utc + 3600000 * offset);

    return nd;
}
function formatDate(date) {
    let d = new Date(date),
        month = '' + (d.getMonth() + 1),
        day = '' + d.getDate(),
        year = d.getFullYear();

    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;
    return [year, month, day].join('-');
}
function numberWithCommas(x) {
    return x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
function addZero(i) {
    if (i < 10) {
        i = "0" + i;
    }
    return i;
}
function handleTimeCreate(time, onlyDate) {
    let today = new Date();
    let createdAt = new Date(time);
    let date = addZero(createdAt.getDate());
    let hour = addZero(createdAt.getHours());
    let minutes = addZero(createdAt.getMinutes());
    let month_vi = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
    let month_en = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    let vi_month = month_vi[createdAt.getMonth()];
    let en_month = month_en[createdAt.getMonth()];
    let year = createdAt.getFullYear();
    if (onlyDate) {
        return date + "/" + vi_month + "/" + year
    }
    return date + "/" + vi_month + "/" + year + " - " + hour + ":" + minutes;
}
function millisToSeconds(millis) {
    let minutes = Math.floor(millis / 60000) * 60;
    let seconds = Math.floor(millis % 60000) / 1000;
    let durations = (minutes + seconds).toFixed(0);
    return +durations;
}
function handleDuration(time) {
    var minutes = "0" + Math.floor(time / 60);
    var seconds = "0" + (time - minutes * 60);
    return minutes.substr(-2) + ":" + seconds.substr(-2);
}

function handleStartTimeZoho(time ){
    let createdAt = new Date(time);
    let date = addZero(createdAt.getDate());
    let hour = addZero(createdAt.getHours());
    let minutes = addZero(createdAt.getMinutes());
    let seconds = addZero(createdAt.getSeconds());
    let month_vi = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
    let vi_month = month_vi[createdAt.getMonth()];
    let year = createdAt.getFullYear();
    return `${year}-${vi_month}-${date}T${hour}:${minutes}:${seconds}`
}

function handleTimeBitrix(time) {
    let createdAt = new Date(time);
    let date = addZero(createdAt.getDate());
    let hour = addZero(createdAt.getHours());
    let minutes = addZero(createdAt.getMinutes());
    let seconds = addZero(createdAt.getSeconds());
    let month_vi = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
    let vi_month = month_vi[createdAt.getMonth()];
    let year = createdAt.getFullYear();
    return `${year}-${vi_month}-${date}T${hour}:${minutes}:${seconds}+07:00`;
}

function timeout(m) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

export { checkStatus, calcTime, formatDate, numberWithCommas, handleTimeCreate, millisToSeconds, handleDuration, handleStartTimeZoho, handleTimeBitrix, timeout }