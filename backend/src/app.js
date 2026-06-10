const express = require('express');
const app =express();
const passport = require("passport");
const cookieParser = require('cookie-parser');
const authRoutes = require('./modules/auth/auth.route');
require("./config/passport");

app.use(passport.initialize());
app.use(express.json());
app.use(cookieParser());

app.use('/api/auth', authRoutes);

module.exports = app;