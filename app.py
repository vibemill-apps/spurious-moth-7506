import os
import random
from datetime import datetime
from flask import Flask, render_template, jsonify, request
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', os.urandom(24).hex())
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///studymap.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

class StudySpot(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    category = db.Column(db.String(50))
    noise_level = db.Column(db.String(20))  # original static label
    base_noise_db = db.Column(db.Float, default=50.0)
    total_seats = db.Column(db.Integer, default=30)
    base_available_seats = db.Column(db.Integer, default=20)
    outlet_density = db.Column(db.String(20))  # low, medium, high
    description = db.Column(db.Text)
    image_url = db.Column(db.String(200))  # base url
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self, noisy=False):
        # Simulate real-time noise and occupancy
        if noisy:
            noise_db = max(10, self.base_noise_db + random.uniform(-5, 5))
            occupied = self.total_seats - self.base_available_seats + random.randint(-3, 3)
            occupied = max(0, min(self.total_seats, occupied))
            available = self.total_seats - occupied
            occupancy_pct = int((occupied / self.total_seats) * 100) if self.total_seats > 0 else 0
        else:
            noise_db = self.base_noise_db
            available = self.base_available_seats
            occupied = self.total_seats - self.base_available_seats
            occupancy_pct = int((occupied / self.total_seats) * 100) if self.total_seats > 0 else 0

        # Map noise level label from current dB
        if noise_db < 45:
            noise_level = 'silent'
        elif noise_db < 60:
            noise_level = 'moderate'
        else:
            noise_level = 'social'

        # Live photo simulation: add random sig to Unsplash URL
        live_img = self.image_url
        if 'unsplash' in live_img:
            live_img = live_img.split('?')[0] + f'?sig={random.randint(1,99999)}'

        return {
            'id': self.id,
            'name': self.name,
            'lat': self.latitude,
            'lng': self.longitude,
            'category': self.category,
            'noise_level': noise_level,
            'noise_db': round(noise_db, 1),
            'seats_available': available,
            'total_seats': self.total_seats,
            'occupancy': occupancy_pct,
            'outlet_density': self.outlet_density,
            'description': self.description,
            'image_url': live_img,
        }

def seed_data():
    if StudySpot.query.first() is None:
        spots = [
            StudySpot(name='Shapiro Library - Silent Study 3rd Floor', latitude=42.2756, longitude=-83.7355, category='Library', noise_level='silent', base_noise_db=35.0, total_seats=80, base_available_seats=35, outlet_density='high', description='Absolute silence, individual carrels.', image_url='https://source.unsplash.com/400x300/?library,quiet'),
            StudySpot(name='Hatcher Graduate Library - South Reading Room', latitude=42.2765, longitude=-83.7353, category='Library', noise_level='silent', base_noise_db=38.0, total_seats=60, base_available_seats=20, outlet_density='high', description='Grand reading room with natural light.', image_url='https://source.unsplash.com/400x300/?reading,room'),
            StudySpot(name='Michigan Union - Idea Hub', latitude=42.2756, longitude=-83.7410, category='Lounge', noise_level='moderate', base_noise_db=55.0, total_seats=40, base_available_seats=15, outlet_density='medium', description='Collaborative space, some chatter.', image_url='https://source.unsplash.com/400x300/?student,lounge'),
            StudySpot(name='Mason Hall - Quiet Study Lounge', latitude=42.2756, longitude=-83.7400, category='Quiet Space', noise_level='silent', base_noise_db=32.0, total_seats=30, base_available_seats=12, outlet_density='high', description='Small, often empty.', image_url='https://source.unsplash.com/400x300/?study,room'),
            StudySpot(name='Duderstadt Center - Group Study', latitude=42.2920, longitude=-83.7170, category='Lounge', noise_level='social', base_noise_db=70.0, total_seats=100, base_available_seats=40, outlet_density='high', description='Open group work, food friendly.', image_url='https://source.unsplash.com/400x300/?group,study'),
            StudySpot(name='Pierpont Commons - West Lounge', latitude=42.2895, longitude=-83.7238, category='Lounge', noise_level='moderate', base_noise_db=50.0, total_seats=50, base_available_seats=25, outlet_density='medium', description='Central spot with food nearby.', image_url='https://source.unsplash.com/400x300/?commons,cafe'),
            StudySpot(name='Law Library - Reading Room', latitude=42.2730, longitude=-83.7380, category='Library', noise_level='silent', base_noise_db=30.0, total_seats=70, base_available_seats=30, outlet_density='high', description='Perfect silence, wood paneling.', image_url='https://source.unsplash.com/400x300/?law,library'),
            StudySpot(name='Ross School of Business - Winter Garden', latitude=42.2757, longitude=-83.7384, category='Lounge', noise_level='social', base_noise_db=65.0, total_seats=90, base_available_seats=20, outlet_density='low', description='Bustling, few outlets.', image_url='https://source.unsplash.com/400x300/?business,school'),
            StudySpot(name='Undergraduate Science Building - Atrium', latitude=42.2762, longitude=-83.7360, category='Quiet Space', noise_level='moderate', base_noise_db=48.0, total_seats=25, base_available_seats=15, outlet_density='medium', description='Bright atrium, plants.', image_url='https://source.unsplash.com/400x300/?science,atrium'),
            StudySpot(name='Angell Hall - Computing Lab', latitude=42.2757, longitude=-83.7389, category='Quiet Space', noise_level='moderate', base_noise_db=52.0, total_seats=40, base_available_seats=25, outlet_density='high', description='Computers with dual monitors.', image_url='https://source.unsplash.com/400x300/?computer,lab'),
        ]
        db.session.add_all(spots)
        db.session.commit()

with app.app_context():
    db.create_all()
    seed_data()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/points')
def get_points():
    spots = StudySpot.query.all()
    data = [spot.to_dict(noisy=True) for spot in spots]
    return jsonify(data)

if __name__ == '__main__':
    app.run(debug=True)
# not sure why
# recheck this
# trying
# good enough
# works
# nudge
# fix later
# good enough
