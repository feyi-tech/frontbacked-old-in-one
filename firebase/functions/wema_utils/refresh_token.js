const { default: axios } = require('axios');

const refreshAlatToken = ({ token, customerId, username }) => {
  return axios.post(
    'https://apibox.alat.ng/afbidentity/api/auth/refresh-token',
    {
      customerId,
      token,
      username
    },
    {
      headers: {
        'accept': 'application/json, text/plain, */*',
        'content-type': 'application/json',
        'authorization': `Bearer ${token}`,
        'ocp-apim-subscription-key': '6f36d1d1bb9446929fc827194f908cb5',
        'origin': 'https://business.alat.ng',
        'referer': 'https://business.alat.ng/',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
      }
    }
  ).then((res) => res.data.data);
  /*
  {
    accessToken: "",
    username: "",
    customerId: ""
  }
  */
};

module.exports = refreshAlatToken;