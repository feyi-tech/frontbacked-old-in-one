/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: false,
  typescript: {
    // !! WARN !!
    // Dangerously allow production builds to successfully complete even if
    // your project has type errors.
    // !! WARN !!
    ignoreBuildErrors: true,
  },
  eslint: {
    // Warning: This allows production builds to successfully complete even if
    // your project has ESLint errors.
    ignoreDuringBuilds: true,
  },
  trailingSlash: true,

  reactStrictMode: false,//disable hydration mismatch error
}


const obfuscatorOptions = {
  stringArrayRotate: true,
  stringArrayShuffle: true,
}

const pluginOptions = {
  
}


module.exports = {

  ...nextConfig 

}