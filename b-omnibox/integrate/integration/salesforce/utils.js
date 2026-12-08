
function formatDate(date) {
    var d = new Date(date),
      month = '' + (d.getMonth() + 1),
      day = '' + d.getDate(),
      year = d.getFullYear();
  
    if (month.length < 2)
      month = '0' + month;
    if (day.length < 2)
      day = '0' + day;
  
    return [year, month, day].join('-');
  }
  
function calcTime(date,offset) {
  
    d = new Date(date);
  
    utc = d.getTime() + (d.getTimezoneOffset() * 60000);
  
    nd = new Date(utc + (3600000 * offset));
  
    return nd
  }
  
  
module.exports = {
    formatDate,
    calcTime
}