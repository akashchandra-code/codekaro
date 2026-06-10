const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const crypto = require("crypto");
const userModel = require("../modules/auth/user.model");

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      callbackURL: "/api/auth/google/callback",
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        let user = await userModel.findOne({ googleId: profile.id });

        if (user) {
          return done(null, user);
        }

        const email = profile.emails[0].value;
        user = await userModel.findOne({ email });

        if (user) {
          user.googleId = profile.id;
          user.authProvider = "google";
          await user.save();
          return done(null, user);
        }

        let baseUsername = email.split("@")[0].replace(/[^a-zA-Z0-9]/g, "");
        let isUnique = false;
        let finalUsername = baseUsername;

        while (!isUnique) {
          const exists = await userModel.findOne({ username: finalUsername });
          if (!exists) {
            isUnique = true;
          } else {
            finalUsername = `${baseUsername}${crypto.randomInt(1000, 9999)}`;
          }
        }

        user = await userModel.create({
          username: finalUsername,
          name: profile.displayName,
          email: email,
          googleId: profile.id,
          authProvider: "google",
          isVerified: true,
        });

        return done(null, user);
      } catch (error) {
        return done(error, null);
      }
    }
  )
);

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await userModel.findById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});